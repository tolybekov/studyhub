import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useMatchScore } from "./useMatchScore";
import type { MatchableItem } from "@/lib/matching";

/**
 * Fetches a one-sentence AI explanation that aligns with the deterministic color.
 * Falls back to the local explanation on any error.
 */
export const useMatchExplanation = (
  item: MatchableItem | null,
  enabled: boolean
) => {
  const { user } = useAuth();
  const { score, schedule, availability } = useMatchScore();

  const local = item ? score(item) : null;

  return useQuery({
    queryKey: [
      "match_explanation",
      user?.id,
      item?.kind,
      item?.id,
      item?.date,
      item?.start_time,
      item?.end_time,
      local?.color,
    ],
    enabled: !!item && !!user && enabled && !!local,
    staleTime: 1000 * 60 * 10,
    queryFn: async (): Promise<{ explanation: string; color: string }> => {
      if (!item || !local) throw new Error("no item");
      try {
        const { data, error } = await supabase.functions.invoke("match-explanation", {
          body: {
            item,
            color: local.color,
            deterministic_reason: local.explanation,
            availability,
            schedule: schedule.filter((s) => s.date === item.date),
          },
        });
        if (error) throw error;
        return {
          explanation: data?.explanation || local.explanation,
          color: local.color,
        };
      } catch {
        return { explanation: local.explanation, color: local.color };
      }
    },
  });
};
