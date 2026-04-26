import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { todayYMD } from "@/lib/dateUtils";
import type { StudyGroupWithMeta, StudyGroupParticipant } from "./useStudyGroups";
import type { EventWithMeta, EventParticipant } from "./useEvents";

export interface PastStudyGroup extends StudyGroupWithMeta {
  rated_count: number;
  total_to_rate: number;
  fully_rated: boolean;
}

export interface PastEvent extends EventWithMeta {}

const isPastDate = (date: string, start_time: string) => {
  const today = todayYMD();
  if (date < today) return true;
  if (date > today) return false;
  // same day - check time
  const [h, m] = start_time.split(":").map(Number);
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + (m || 0);
};

/** Past study groups where the user was host or participant. */
export const usePastStudyGroups = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["past_study_groups", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<PastStudyGroup[]> => {
      if (!user) return [];

      // Fetch groups where user is creator
      const { data: hosted, error: hostedErr } = await supabase
        .from("study_groups")
        .select("*")
        .eq("creator_id", user.id);
      if (hostedErr) throw hostedErr;

      // Fetch group ids where user is participant
      const { data: myParts, error: partsErr } = await supabase
        .from("study_group_participants")
        .select("group_id")
        .eq("user_id", user.id);
      if (partsErr) throw partsErr;

      const partGroupIds = Array.from(new Set((myParts ?? []).map((p) => p.group_id)));
      let joined: any[] = [];
      if (partGroupIds.length > 0) {
        const { data, error } = await supabase
          .from("study_groups")
          .select("*")
          .in("id", partGroupIds);
        if (error) throw error;
        joined = data ?? [];
      }

      const all = [...(hosted ?? []), ...joined];
      const byId = new Map<string, any>();
      all.forEach((g) => byId.set(g.id, g));
      const groups = Array.from(byId.values()).filter(
        (g) => g.status === "completed" || isPastDate(g.date, g.end_time)
      );

      if (groups.length === 0) return [];

      const groupIds = groups.map((g) => g.id);
      const creatorIds = Array.from(new Set(groups.map((g) => g.creator_id)));

      const [{ data: parts }, { data: ratings }] = await Promise.all([
        supabase
          .from("study_group_participants")
          .select("group_id, user_id")
          .in("group_id", groupIds),
        supabase
          .from("study_group_ratings")
          .select("study_group_id, rated_user_id")
          .eq("rater_id", user.id)
          .in("study_group_id", groupIds),
      ]);

      const participantUserIds = Array.from(
        new Set((parts ?? []).map((p) => p.user_id))
      );
      const allUserIds = Array.from(new Set([...creatorIds, ...participantUserIds]));

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, username, major, class_level, preferred_study_style, bio")
        .in("id", allUserIds);

      const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

      const ratedByGroup = new Map<string, Set<string>>();
      (ratings ?? []).forEach((r) => {
        if (!ratedByGroup.has(r.study_group_id))
          ratedByGroup.set(r.study_group_id, new Set());
        ratedByGroup.get(r.study_group_id)!.add(r.rated_user_id);
      });

      const result: PastStudyGroup[] = groups.map((g) => {
        const groupParts = (parts ?? []).filter((p) => p.group_id === g.id);
        const creator = profileMap.get(g.creator_id);
        const participants: StudyGroupParticipant[] = groupParts
          .map((p) => {
            const prof = profileMap.get(p.user_id);
            if (!prof) return null;
            return {
              user_id: p.user_id,
              full_name: prof.full_name || "",
              username: prof.username || "",
              major: prof.major || "",
              class_level: prof.class_level || "",
              preferred_study_style: prof.preferred_study_style || "",
              bio: prof.bio || "",
            };
          })
          .filter((p): p is StudyGroupParticipant => p !== null);

        // Rateable people: everyone in the group except the current user
        const rateableIds = new Set<string>();
        if (g.creator_id !== user.id) rateableIds.add(g.creator_id);
        groupParts.forEach((p) => {
          if (p.user_id !== user.id) rateableIds.add(p.user_id);
        });

        const ratedSet = ratedByGroup.get(g.id) ?? new Set();
        let ratedCount = 0;
        rateableIds.forEach((id) => {
          if (ratedSet.has(id)) ratedCount++;
        });

        return {
          ...g,
          status: (g.status === "completed" ? "completed" : "active") as
            | "active"
            | "completed",
          ended_at: g.ended_at ?? null,
          creator_name: creator?.full_name || creator?.username || "Unknown",
          creator_username: creator?.username || "",
          creator_bio: creator?.bio || "",
          participant_count: groupParts.length,
          user_has_joined: groupParts.some((p) => p.user_id === user.id),
          participants,
          rated_count: ratedCount,
          total_to_rate: rateableIds.size,
          fully_rated: rateableIds.size > 0 && ratedCount >= rateableIds.size,
        };
      });

      // Sort newest first
      result.sort((a, b) => {
        const ak = `${a.date} ${a.end_time}`;
        const bk = `${b.date} ${b.end_time}`;
        return bk.localeCompare(ak);
      });
      return result;
    },
  });
};

/** Past events where the user was host or participant. */
export const usePastEvents = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["past_events", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<PastEvent[]> => {
      if (!user) return [];

      const { data: hosted } = await supabase
        .from("events")
        .select("*")
        .eq("creator_id", user.id);

      const { data: myParts } = await supabase
        .from("event_participants")
        .select("event_id")
        .eq("user_id", user.id);

      const partEventIds = Array.from(new Set((myParts ?? []).map((p) => p.event_id)));
      let joined: any[] = [];
      if (partEventIds.length > 0) {
        const { data } = await supabase.from("events").select("*").in("id", partEventIds);
        joined = data ?? [];
      }

      const all = [...(hosted ?? []), ...joined];
      const byId = new Map<string, any>();
      all.forEach((e) => byId.set(e.id, e));
      const events = Array.from(byId.values()).filter((e) =>
        isPastDate(e.date, e.end_time)
      );
      if (events.length === 0) return [];

      const creatorIds = Array.from(new Set(events.map((e) => e.creator_id)));
      const eventIds = events.map((e) => e.id);

      const { data: parts } = await supabase
        .from("event_participants")
        .select("event_id, user_id")
        .in("event_id", eventIds);

      const participantUserIds = Array.from(new Set((parts ?? []).map((p) => p.user_id)));
      const allUserIds = Array.from(new Set([...creatorIds, ...participantUserIds]));

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, username")
        .in("id", allUserIds);
      const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

      const result: PastEvent[] = events.map((e) => {
        const ep = (parts ?? []).filter((p) => p.event_id === e.id);
        const creator = profileMap.get(e.creator_id);
        const participants: EventParticipant[] = ep
          .map((p) => {
            const prof = profileMap.get(p.user_id);
            if (!prof) return null;
            return {
              user_id: p.user_id,
              full_name: prof.full_name || "",
              username: prof.username || "",
            };
          })
          .filter((p): p is EventParticipant => p !== null);
        return {
          ...e,
          creator_name: creator?.full_name || creator?.username || "Unknown",
          participant_count: ep.length,
          user_has_joined: ep.some((p) => p.user_id === user.id),
          participants,
        };
      });

      result.sort((a, b) => {
        const ak = `${a.date} ${a.end_time}`;
        const bk = `${b.date} ${b.end_time}`;
        return bk.localeCompare(ak);
      });
      return result;
    },
  });
};
