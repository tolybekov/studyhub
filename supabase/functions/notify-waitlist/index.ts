// Notify the next user in a study group's waitlist when a spot opens.
// Sends email via Resend using RESEND_API_KEY secret.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface Payload {
  group_id: string;
}

const formatTime = (t: string) => {
  // "HH:MM:SS" -> "h:MM AM/PM"
  const [hStr, m] = t.split(":");
  const h = parseInt(hStr, 10);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${m} ${period}`;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    const PUBLIC_APP_URL =
      Deno.env.get("PUBLIC_APP_URL") ?? req.headers.get("origin") ?? "";

    if (!RESEND_API_KEY) {
      return new Response(
        JSON.stringify({ error: "RESEND_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { group_id } = (await req.json()) as Payload;
    if (!group_id) {
      return new Response(JSON.stringify({ error: "group_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    // Load group
    const { data: group, error: gErr } = await admin
      .from("study_groups")
      .select("id, subject, topic, date, start_time, end_time, location, max_participants, creator_id")
      .eq("id", group_id)
      .maybeSingle();
    if (gErr) throw gErr;
    if (!group) {
      return new Response(JSON.stringify({ error: "group not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check capacity
    const { count: partCount, error: pcErr } = await admin
      .from("study_group_participants")
      .select("user_id", { count: "exact", head: true })
      .eq("group_id", group_id);
    if (pcErr) throw pcErr;

    const openSeats = group.max_participants - (partCount ?? 0);
    if (openSeats <= 0) {
      return new Response(
        JSON.stringify({ ok: true, notified: 0, reason: "no_open_seats" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Pull next N un-notified waitlist entries (FIFO)
    const { data: waitlist, error: wErr } = await admin
      .from("study_group_waitlist")
      .select("id, user_id, created_at")
      .eq("group_id", group_id)
      .is("notified_at", null)
      .order("created_at", { ascending: true })
      .limit(openSeats);
    if (wErr) throw wErr;

    if (!waitlist || waitlist.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, notified: 0, reason: "empty_waitlist" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch notification emails from profiles (set during signup / profile edit)
    const userIds = waitlist.map((w) => w.user_id);
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, full_name, username, notification_email")
      .in("id", userIds);
    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

    const joinLink = PUBLIC_APP_URL ? `${PUBLIC_APP_URL.replace(/\/$/, "")}/groups` : "";

    let sent = 0;
    for (const entry of waitlist) {
      const profile = profileMap.get(entry.user_id);
      const email = profile?.notification_email?.trim();
      if (!email) {
        console.warn("skip waitlist entry, no notification_email", entry.user_id);
        continue;
      }
      const username = profile?.full_name || profile?.username || "there";

      const subject = "Spot Available in Your Study Group";
      const body = `Hello ${username},\n\nGood news!\n\nA spot just opened up in the study group you were interested in:\n\n📚 ${group.subject} – ${group.topic}\n🕒 ${formatTime(group.start_time)} – ${formatTime(group.end_time)}\n📍 ${group.location || "TBD"}\n\nYou can now join the group before it fills again.\n\n👉 Click here to join:\n${joinLink}\n\nHurry — spots are limited!`;

      const html = `<div style="font-family:system-ui,-apple-system,sans-serif;color:#0f172a;line-height:1.55">
        <p>Hello <strong>${username}</strong>,</p>
        <p>Good news! A spot just opened up in the study group you were interested in:</p>
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:14px;margin:14px 0;background:#f8fafc">
          <p style="margin:0 0 6px"><strong>📚 ${group.subject}</strong> — ${group.topic}</p>
          <p style="margin:0 0 6px">🕒 ${formatTime(group.start_time)} – ${formatTime(group.end_time)}</p>
          <p style="margin:0">📍 ${group.location || "TBD"}</p>
        </div>
        <p>You can now join the group before it fills again.</p>
        ${joinLink ? `<p><a href="${joinLink}" style="background:#0f172a;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;display:inline-block">Join the group</a></p>` : ""}
        <p style="color:#64748b;font-size:12px">Hurry — spots are limited!</p>
      </div>`;

      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Study Groups <onboarding@resend.dev>",
          to: [email],
          subject,
          html,
          text: body,
        }),
      });

      if (!resp.ok) {
        const errText = await resp.text();
        console.error("Resend send failed", resp.status, errText);
        continue;
      }

      // Mark as notified (keep entry, don't auto-remove)
      await admin
        .from("study_group_waitlist")
        .update({ notified_at: new Date().toISOString() })
        .eq("id", entry.id);

      sent += 1;
    }

    return new Response(JSON.stringify({ ok: true, notified: sent }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("notify-waitlist error", err);
    const msg = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
