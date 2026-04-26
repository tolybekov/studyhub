import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface ScheduleItem {
  id: string;
  kind: "study_group" | "event";
  date: string; // YYYY-MM-DD
  start_time: string; // HH:MM:SS
  end_time: string;
  title: string;
  role: "host" | "participant";
}

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/**
 * Loads every event/study group the current user is hosting OR attending,
 * so we can check overlaps client-side before create/edit/join.
 */
export const useUserSchedule = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["user_schedule", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<ScheduleItem[]> => {
      if (!user) return [];

      const [
        { data: hostedGroups },
        { data: hostedEvents },
        { data: joinedGroupRows },
        { data: joinedEventRows },
      ] = await Promise.all([
        supabase
          .from("study_groups")
          .select("id, date, start_time, end_time, topic, subject")
          .eq("creator_id", user.id),
        supabase
          .from("events")
          .select("id, date, start_time, end_time, title")
          .eq("creator_id", user.id),
        supabase
          .from("study_group_participants")
          .select("group_id")
          .eq("user_id", user.id),
        supabase
          .from("event_participants")
          .select("event_id")
          .eq("user_id", user.id),
      ]);

      const items: ScheduleItem[] = [];

      (hostedGroups ?? []).forEach((g) =>
        items.push({
          id: g.id,
          kind: "study_group",
          date: g.date,
          start_time: g.start_time,
          end_time: g.end_time,
          title: g.topic || g.subject,
          role: "host",
        })
      );
      (hostedEvents ?? []).forEach((e) =>
        items.push({
          id: e.id,
          kind: "event",
          date: e.date,
          start_time: e.start_time,
          end_time: e.end_time,
          title: e.title,
          role: "host",
        })
      );

      const joinedGroupIds = (joinedGroupRows ?? []).map((r) => r.group_id);
      const joinedEventIds = (joinedEventRows ?? []).map((r) => r.event_id);

      const [{ data: joinedGroups }, { data: joinedEvents }] = await Promise.all([
        joinedGroupIds.length
          ? supabase
              .from("study_groups")
              .select("id, date, start_time, end_time, topic, subject")
              .in("id", joinedGroupIds)
          : Promise.resolve({ data: [] as any[] }),
        joinedEventIds.length
          ? supabase
              .from("events")
              .select("id, date, start_time, end_time, title")
              .in("id", joinedEventIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      (joinedGroups ?? []).forEach((g) =>
        items.push({
          id: g.id,
          kind: "study_group",
          date: g.date,
          start_time: g.start_time,
          end_time: g.end_time,
          title: g.topic || g.subject,
          role: "participant",
        })
      );
      (joinedEvents ?? []).forEach((e) =>
        items.push({
          id: e.id,
          kind: "event",
          date: e.date,
          start_time: e.start_time,
          end_time: e.end_time,
          title: e.title,
          role: "participant",
        })
      );

      return items;
    },
  });
};

export interface ConflictCheckArgs {
  date: string;
  start_time: string; // HH:MM or HH:MM:SS
  end_time: string;
  /** Exclude this {kind,id} pair from the conflict scan (for editing or join-self). */
  excludeId?: string;
  excludeKind?: "study_group" | "event";
}

export const findConflict = (
  schedule: ScheduleItem[],
  { date, start_time, end_time, excludeId, excludeKind }: ConflictCheckArgs
): ScheduleItem | null => {
  const ns = toMin(start_time);
  const ne = toMin(end_time);
  for (const item of schedule) {
    if (item.date !== date) continue;
    if (excludeId && item.id === excludeId && item.kind === excludeKind) continue;
    const es = toMin(item.start_time);
    const ee = toMin(item.end_time);
    if (ns < ee && ne > es) return item;
  }
  return null;
};
