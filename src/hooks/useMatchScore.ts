import { useCallback } from "react";
import { useUserSchedule } from "./useScheduleConflicts";
import { useAvailability } from "./useAvailability";
import { useAuth } from "@/contexts/AuthContext";
import { getMatch, type MatchableItem, type MatchResult } from "@/lib/matching";

/**
 * Returns a synchronous getMatch(item) callable that recomputes whenever
 * schedule or availability data changes (which happens on join/leave/create).
 */
export const useMatchScore = () => {
  const { user } = useAuth();
  const { data: schedule = [] } = useUserSchedule();
  const { data: availability = [] } = useAvailability(user?.id);

  const score = useCallback(
    (item: MatchableItem): MatchResult =>
      getMatch(item, schedule, availability, user?.id),
    [schedule, availability, user?.id]
  );

  return { score, schedule, availability };
};
