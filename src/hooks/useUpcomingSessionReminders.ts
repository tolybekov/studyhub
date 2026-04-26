import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { formatTimeSlot } from "@/lib/dateUtils";

const STORAGE_KEY = "studyhub_upcoming_reminders_sent";
const SOON_WINDOW_MS = 30 * 60 * 1000; // 30 minutes
const POLL_INTERVAL_MS = 60 * 1000; // every minute

const getSentSet = (): Set<string> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
};

const saveSentSet = (set: Set<string>) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
};

const sessionStartTime = (date: string, startTime: string): number => {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = String(startTime).split(":").map(Number);
  return new Date(y, mo - 1, d, h, mi || 0).getTime();
};

/**
 * Polls the user's upcoming study groups and posts an in-app notification
 * once per session when it's starting within 30 minutes.
 * Idempotent: tracks which session IDs already received a "starts soon" ping
 * via localStorage so we don't spam.
 */
export const useUpcomingSessionReminders = () => {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    const check = async () => {
      const todayIso = new Date().toISOString().split("T")[0];

      // Fetch active groups the user hosts or has joined, on or after today.
      const { data: hosting } = await supabase
        .from("study_groups")
        .select("id, subject, topic, date, start_time, status, creator_id")
        .eq("creator_id", user.id)
        .eq("status", "active")
        .gte("date", todayIso);

      const { data: joinedRows } = await supabase
        .from("study_group_participants")
        .select(
          "group_id, study_groups!inner(id, subject, topic, date, start_time, status)"
        )
        .eq("user_id", user.id);

      const joined = (joinedRows ?? [])
        .map((r: any) => r.study_groups)
        .filter((g: any) => g && g.status === "active" && g.date >= todayIso);

      const all = [...(hosting ?? []), ...joined];
      const seen = new Set<string>();
      const unique = all.filter((g: any) => {
        if (seen.has(g.id)) return false;
        seen.add(g.id);
        return true;
      });

      const sentSet = getSentSet();
      const now = Date.now();
      const toInsert: any[] = [];

      for (const g of unique as any[]) {
        const startsAt = sessionStartTime(g.date, g.start_time);
        const delta = startsAt - now;
        if (delta > 0 && delta <= SOON_WINDOW_MS && !sentSet.has(g.id)) {
          const label = `${g.subject}${g.topic ? ` — ${g.topic}` : ""}`;
          toInsert.push({
            user_id: user.id,
            type: "upcoming",
            title: "Your study session starts soon",
            message: `${label} starts at ${formatTimeSlot(g.start_time)}.`,
            action_label: "View Session",
            action_link: `/groups?group=${g.id}`,
            related_group_id: g.id,
          });
          sentSet.add(g.id);
        }
      }

      if (toInsert.length > 0 && !cancelled) {
        await supabase.from("notifications").insert(toInsert);
        saveSentSet(sentSet);
      }
    };

    check();
    const interval = setInterval(check, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user]);
};
