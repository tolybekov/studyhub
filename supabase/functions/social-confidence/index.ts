import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const PUBLIC_FIELDS =
  "id, full_name, username, major, class_level, bio, preferred_study_style, location_preference, preferred_study_times";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { group_id } = await req.json();
    if (!group_id || typeof group_id !== "string") {
      return new Response(JSON.stringify({ error: "group_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = userData.user.id;

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Fetch group, current user profile, participants
    const [{ data: group }, { data: me }, { data: parts }] = await Promise.all([
      admin
        .from("study_groups")
        .select(
          "id, creator_id, subject, topic, location, max_participants, description, date, start_time, end_time"
        )
        .eq("id", group_id)
        .maybeSingle(),
      admin.from("profiles").select(PUBLIC_FIELDS).eq("id", userId).maybeSingle(),
      admin
        .from("study_group_participants")
        .select("user_id")
        .eq("group_id", group_id),
    ]);

    if (!group) {
      return new Response(JSON.stringify({ error: "Group not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const participantIds = (parts ?? []).map((p) => p.user_id);
    const profileIds = Array.from(
      new Set([group.creator_id, ...participantIds])
    );
    const { data: profiles } = await admin
      .from("profiles")
      .select(PUBLIC_FIELDS)
      .in("id", profileIds);

    const profileMap = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    const host = profileMap.get(group.creator_id) ?? null;
    const joined = participantIds
      .filter((id) => id !== group.creator_id)
      .map((id) => profileMap.get(id))
      .filter(Boolean);

    // ===== Rating history summary (privacy-preserving) =====
    // Group members the current user has interacted with previously.
    const memberIds = profileIds.filter((id) => id !== userId);

    let positive_history_count = 0;
    let negative_history_count = 0;
    let neutral_history_count = 0;
    let has_strong_negative_match = false;
    let has_strong_positive_match = false;
    let received_negative_count = 0;
    let received_positive_count = 0;

    if (memberIds.length > 0) {
      // Ratings the current user wrote about these members (any past group)
      const { data: outgoing } = await admin
        .from("study_group_ratings")
        .select("rated_user_id, rating")
        .eq("rater_id", userId)
        .in("rated_user_id", memberIds);

      // Ratings these members wrote about the current user
      const { data: incoming } = await admin
        .from("study_group_ratings")
        .select("rater_id, rating")
        .eq("rated_user_id", userId)
        .in("rater_id", memberIds);

      // Aggregate outgoing per rated user (use latest avg-ish via average)
      const outAgg = new Map<string, { sum: number; n: number }>();
      (outgoing ?? []).forEach((r: any) => {
        const cur = outAgg.get(r.rated_user_id) ?? { sum: 0, n: 0 };
        cur.sum += r.rating;
        cur.n += 1;
        outAgg.set(r.rated_user_id, cur);
      });
      outAgg.forEach(({ sum, n }) => {
        const avg = sum / n;
        if (avg <= 2) {
          negative_history_count += 1;
          if (avg <= 1.5) has_strong_negative_match = true;
        } else if (avg >= 4) {
          positive_history_count += 1;
          if (avg >= 4.5) has_strong_positive_match = true;
        } else {
          neutral_history_count += 1;
        }
      });

      const inAgg = new Map<string, { sum: number; n: number }>();
      (incoming ?? []).forEach((r: any) => {
        const cur = inAgg.get(r.rater_id) ?? { sum: 0, n: 0 };
        cur.sum += r.rating;
        cur.n += 1;
        inAgg.set(r.rater_id, cur);
      });
      inAgg.forEach(({ sum, n }) => {
        const avg = sum / n;
        if (avg <= 2) received_negative_count += 1;
        else if (avg >= 4) received_positive_count += 1;
      });
    }

    const ratingSummary = {
      positive_history_count,
      negative_history_count,
      neutral_history_count,
      has_strong_negative_match,
      has_strong_positive_match,
      received_negative_count,
      received_positive_count,
    };

    const groupDetails = {
      subject: group.subject,
      topic: group.topic,
      location: group.location,
      max_participants: group.max_participants,
      current_participants: participantIds.length,
      description: group.description,
    };

    const stripId = (p: any) => {
      if (!p) return null;
      const { id: _omit, ...rest } = p;
      return rest;
    };

    const prompt = `You are an AI social comfort analyzer for a student study group platform.

Your job is to estimate how socially comfortable a student may feel joining a study group.

Analyze:
- current student's public profile
- host public profile
- joined students' public profiles
- study group subject/topic
- group size
- preferred study style
- preferred location
- past rating history between the current student and group members

Important:
Past ratings are strong signals.
If the current student previously rated a group member 1 or 2 stars, reduce confidence.
If the current student previously rated a group member 4 or 5 stars, increase confidence.
If a group member previously rated the current student poorly, slightly reduce confidence.
If both users rated each other positively before, increase confidence.

Do not make sensitive assumptions.
Do not expose private rating details directly.
Do not say "you rated Alex badly."
Instead use general phrasing like:
- "Past study experience suggests this group may be less comfortable."
- "You have had positive study experiences with some members before."

Return only valid JSON:

{
  "confidence_score": 82,
  "comfort_label": "High Comfort",
  "explanation": "This group may feel comfortable because..."
}

Rules:
- confidence_score must be between 0 and 100
- explanation must be 1-2 sentences, max 40 words
- never name specific members in the explanation when referring to ratings

Current student profile:
${JSON.stringify(stripId(me))}

Study group details:
${JSON.stringify(groupDetails)}

Host profile:
${JSON.stringify(stripId(host))}

Joined student profiles:
${JSON.stringify(joined.map(stripId))}

Past rating history summary (aggregated, no names):
${JSON.stringify(ratingSummary)}`;

    const aiResp = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [{ role: "user", content: prompt }],
          tools: [
            {
              type: "function",
              function: {
                name: "report_confidence",
                description: "Report estimated social comfort.",
                parameters: {
                  type: "object",
                  properties: {
                    confidence_score: {
                      type: "integer",
                      minimum: 0,
                      maximum: 100,
                    },
                    comfort_label: {
                      type: "string",
                      enum: ["High Comfort", "Moderate Comfort", "Low Comfort"],
                    },
                    explanation: { type: "string" },
                  },
                  required: ["confidence_score", "comfort_label", "explanation"],
                  additionalProperties: false,
                },
              },
            },
          ],
          tool_choice: {
            type: "function",
            function: { name: "report_confidence" },
          },
        }),
      }
    );

    if (aiResp.status === 429) {
      return new Response(
        JSON.stringify({ error: "Rate limit exceeded, try again shortly." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (aiResp.status === 402) {
      return new Response(JSON.stringify({ error: "AI credits exhausted." }), {
        status: 402,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("AI gateway error:", aiResp.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = await aiResp.json();
    const toolCall = aiData?.choices?.[0]?.message?.tool_calls?.[0];
    let result = { confidence_score: 60, comfort_label: "Moderate Comfort", explanation: "Could not analyze fully — use your judgment." };
    if (toolCall?.function?.arguments) {
      try {
        const parsed = JSON.parse(toolCall.function.arguments);
        const score = Math.max(0, Math.min(100, Math.round(Number(parsed.confidence_score) || 0)));
        const label =
          score >= 80 ? "High Comfort" : score >= 50 ? "Moderate Comfort" : "Low Comfort";
        result = {
          confidence_score: score,
          comfort_label: label,
          explanation: String(parsed.explanation || "").slice(0, 400),
        };
      } catch (e) {
        console.error("parse tool args failed", e);
      }
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("social-confidence error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
