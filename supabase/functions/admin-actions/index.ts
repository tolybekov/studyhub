// Admin actions edge function — destructive operations require admin role.
// Verifies JWT, checks user_roles for admin, then performs action with service role.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

type Action =
  | { action: "delete_user"; user_id: string }
  | { action: "set_role"; user_id: string; role: "admin" | "student" }
  | { action: "delete_study_group"; id: string }
  | { action: "force_end_study_group"; id: string }
  | { action: "force_cancel_study_group"; id: string }
  | { action: "delete_event"; id: string }
  | { action: "force_end_event"; id: string }
  | { action: "force_cancel_event"; id: string }
  | { action: "clear_study_groups" }
  | { action: "clear_events" }
  | { action: "clear_waitlists" }
  | { action: "clear_ratings" }
  | { action: "reset_demo_data" }
  | { action: "delete_all_users" }
  | { action: "promote_self" } // bootstrap: promote current user to admin (only if no admin exists)
  | { action: "ensure_demo_admin" } // promotes calling user to admin IF their username is "admin" (demo)
  | { action: "bootstrap_demo_admin" }; // creates the demo admin user (admin / adminadmin) if it doesn't exist; PUBLIC, no auth required

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    // Peek at the body first so the public bootstrap action can run without auth.
    const body = (await req.json()) as Action;

    if (body.action === "bootstrap_demo_admin") {
      // Create the demo admin auth user if it doesn't exist, with email confirmed,
      // and grant the admin role. Idempotent.
      const email = "admin@studyapp.local";
      const password = "adminadmin";

      // Check if user exists already by listing (small project; OK for demo).
      const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
      let existing = list?.users?.find((u) => u.email === email);

      if (!existing) {
        const { data: created, error: createErr } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: "Demo Admin",
            username: "admin",
            notification_email: "admin@studyhub.local",
            major: "Administration",
            class_level: "Staff",
          },
        });
        if (createErr) return json({ error: createErr.message }, 400);
        existing = created.user!;
      }

      await admin
        .from("user_roles")
        .upsert({ user_id: existing.id, role: "admin" }, { onConflict: "user_id,role" });

      return json({ ok: true });
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "Missing authorization header" }, 401);
    }

    // Verify the JWT and extract user
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return json({ error: "Invalid token" }, 401);
    }
    const userId = userData.user.id;


    // Bootstrap: promote self to admin only if no admin exists yet
    if (body.action === "promote_self") {
      const { data: existing } = await admin
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin")
        .limit(1);
      if (existing && existing.length > 0) {
        return json({ error: "An admin already exists. Ask an admin to promote you." }, 403);
      }
      const { error } = await admin
        .from("user_roles")
        .upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true, message: "You are now admin." });
    }

    // Demo admin: promote the calling user to admin ONLY if their profile.username === 'admin'.
    // Used by the login flow to auto-grant admin to the fixed demo account.
    if (body.action === "ensure_demo_admin") {
      const { data: profile } = await admin
        .from("profiles")
        .select("username")
        .eq("id", userId)
        .maybeSingle();
      if (!profile || profile.username !== "admin") {
        return json({ error: "Not the demo admin account." }, 403);
      }
      const { error } = await admin
        .from("user_roles")
        .upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    // All other actions require admin
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!roleRow) {
      return json({ error: "Unauthorized" }, 403);
    }

    switch (body.action) {
      case "delete_user": {
        if (body.user_id === userId) return json({ error: "Cannot delete yourself" }, 400);
        const { error } = await admin.auth.admin.deleteUser(body.user_id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
      case "set_role": {
        if (body.role === "admin") {
          await admin
            .from("user_roles")
            .upsert({ user_id: body.user_id, role: "admin" }, { onConflict: "user_id,role" });
        } else {
          await admin
            .from("user_roles")
            .delete()
            .eq("user_id", body.user_id)
            .eq("role", "admin");
          await admin
            .from("user_roles")
            .upsert({ user_id: body.user_id, role: "student" }, { onConflict: "user_id,role" });
        }
        return json({ ok: true });
      }
      case "delete_study_group": {
        const { error } = await admin.from("study_groups").delete().eq("id", body.id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
      case "force_end_study_group": {
        const { error } = await admin
          .from("study_groups")
          .update({ status: "completed", ended_at: new Date().toISOString() })
          .eq("id", body.id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
      case "force_cancel_study_group": {
        const { error } = await admin
          .from("study_groups")
          .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
          .eq("id", body.id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
      case "delete_event": {
        const { error } = await admin.from("events").delete().eq("id", body.id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
      case "force_end_event": {
        const { error } = await admin
          .from("events")
          .update({ status: "completed", ended_at: new Date().toISOString() })
          .eq("id", body.id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
      case "force_cancel_event": {
        const { error } = await admin
          .from("events")
          .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
          .eq("id", body.id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
      case "clear_study_groups": {
        await admin.from("study_group_ratings").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("study_group_waitlist").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("study_group_participants").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("study_groups").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        return json({ ok: true });
      }
      case "clear_events": {
        await admin.from("event_participants").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("events").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        return json({ ok: true });
      }
      case "clear_waitlists": {
        await admin.from("study_group_waitlist").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        return json({ ok: true });
      }
      case "clear_ratings": {
        await admin.from("study_group_ratings").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        return json({ ok: true });
      }
      case "reset_demo_data": {
        await admin.from("study_group_ratings").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("study_group_waitlist").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("study_group_participants").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("event_participants").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("manual_schedule_blocks").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("ai_generated_schedules").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("study_groups").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("events").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await admin.from("profile_availability").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        return json({ ok: true });
      }
      case "delete_all_users": {
        const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
        const users = list?.users ?? [];
        for (const u of users) {
          if (u.id === userId) continue; // never delete the current admin
          await admin.auth.admin.deleteUser(u.id);
        }
        return json({ ok: true, deleted: users.length - 1 });
      }
      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
