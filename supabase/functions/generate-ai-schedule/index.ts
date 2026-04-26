import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `You are an AI academic event scheduler.

Create a realistic agenda for the following student study group or event.

Use the exact start time and end time.
Break the full duration into useful time blocks.
Include introductions, main activities, discussion/practice, breaks if the event is long enough, and wrap-up.

Return ONLY valid JSON in this exact format (no markdown, no code fences):

{
  "agenda": [
    {
      "start": "10:00 AM",
      "end": "10:10 AM",
      "title": "Introduction",
      "description": "Quickly introduce the topic and goals."
    }
  ],
  "summary": "Short explanation of why this schedule fits the event."
}`;

function buildUserPrompt(ctx: Record<string, unknown>) {
  return `Event details:
Type: ${ctx.item_type}
Title/Topic: ${ctx.title_or_topic}
Subject: ${ctx.subject}
Description: ${ctx.description}
Start Time: ${ctx.start_time}
End Time: ${ctx.end_time}
Location: ${ctx.location}
Participant Count: ${ctx.participant_count}`;
}

function stripFences(s: string) {
  return s
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Gemini API key is not configured." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const authHeader = req.headers.get("Authorization") ?? "";

    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const user = userData.user;

    const body = await req.json();
    const { item_type, item_id, save } = body as {
      item_type: "study_group" | "event";
      item_id: string;
      save?: { generated_text: string; generated_json: unknown };
    };

    if (!item_type || !item_id || !["study_group", "event"].includes(item_type)) {
      return new Response(JSON.stringify({ error: "Invalid request" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch item & verify host
    let ctx: Record<string, unknown>;
    if (item_type === "study_group") {
      const { data, error } = await supabase
        .from("study_groups")
        .select("id, creator_id, subject, topic, description, start_time, end_time, location, max_participants")
        .eq("id", item_id)
        .maybeSingle();
      if (error || !data) {
        return new Response(JSON.stringify({ error: "Not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (data.creator_id !== user.id) {
        return new Response(JSON.stringify({ error: "Only the host can do this." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { count } = await supabase
        .from("study_group_participants")
        .select("*", { count: "exact", head: true })
        .eq("group_id", item_id);
      ctx = {
        item_type: "study_group",
        title_or_topic: data.topic,
        subject: data.subject,
        description: data.description ?? "",
        start_time: data.start_time,
        end_time: data.end_time,
        location: data.location,
        participant_count: count ?? 0,
      };
    } else {
      const { data, error } = await supabase
        .from("events")
        .select("id, creator_id, title, description, start_time, end_time, location")
        .eq("id", item_id)
        .maybeSingle();
      if (error || !data) {
        return new Response(JSON.stringify({ error: "Not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (data.creator_id !== user.id) {
        return new Response(JSON.stringify({ error: "Only the host can do this." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { count } = await supabase
        .from("event_participants")
        .select("*", { count: "exact", head: true })
        .eq("event_id", item_id);
      ctx = {
        item_type: "event",
        title_or_topic: data.title,
        subject: "",
        description: data.description ?? "",
        start_time: data.start_time,
        end_time: data.end_time,
        location: data.location,
        participant_count: count ?? 0,
      };
    }

    // SAVE path
    if (save) {
      const { data: saved, error: saveErr } = await supabase
        .from("ai_generated_schedules")
        .insert({
          item_type,
          item_id,
          creator_id: user.id,
          ai_provider: "Gemini",
          generated_text: save.generated_text,
          generated_json: save.generated_json as object,
        })
        .select()
        .single();
      if (saveErr) {
        return new Response(JSON.stringify({ error: saveErr.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ saved }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GENERATE path — call Lovable AI Gateway (Gemini)
    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(ctx) },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!aiResp.ok) {
      if (aiResp.status === 429) {
        return new Response(
          JSON.stringify({ error: "AI scheduler is temporarily unavailable. Please try again." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (aiResp.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Please add credits in workspace settings." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const t = await aiResp.text();
      console.error("AI error:", aiResp.status, t);
      return new Response(
        JSON.stringify({ error: "AI scheduler is temporarily unavailable. Please try again." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const aiData = await aiResp.json();
    const raw: string = aiData?.choices?.[0]?.message?.content ?? "";
    let parsed: { agenda?: unknown[]; summary?: string };
    try {
      parsed = JSON.parse(stripFences(raw));
    } catch (e) {
      console.error("Parse error:", e, raw);
      return new Response(
        JSON.stringify({ error: "AI returned an unexpected format. Please try again." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        generated_json: parsed,
        generated_text: raw,
        generated_at: new Date().toISOString(),
        ai_provider: "Gemini",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("Function error:", e);
    return new Response(
      JSON.stringify({ error: "AI scheduler is temporarily unavailable. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
