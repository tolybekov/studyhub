import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface SocialConfidence {
  confidence_score: number;
  comfort_label: "High Comfort" | "Moderate Comfort" | "Low Comfort";
  explanation: string;
}

export const useSocialConfidence = (groupId: string | undefined, enabled: boolean) => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["social_confidence", groupId, user?.id],
    enabled: !!groupId && !!user && enabled,
    staleTime: 1000 * 60 * 10,
    queryFn: async (): Promise<SocialConfidence> => {
      const { data, error } = await supabase.functions.invoke("social-confidence", {
        body: { group_id: groupId },
      });
      if (error) throw error;
      return data as SocialConfidence;
    },
  });
};
