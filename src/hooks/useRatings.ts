import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export interface RatingInput {
  study_group_id: string;
  rated_user_id: string;
  rating: number;
  feedback?: string;
}

/** Ratings the current user has already submitted for a given group. */
export const useMyRatingsForGroup = (groupId: string | undefined) => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my_ratings_for_group", groupId, user?.id],
    enabled: !!groupId && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("study_group_ratings")
        .select("rated_user_id, rating, feedback")
        .eq("study_group_id", groupId!)
        .eq("rater_id", user!.id);
      if (error) throw error;
      const map = new Map<string, { rating: number; feedback: string | null }>();
      (data ?? []).forEach((r: any) =>
        map.set(r.rated_user_id, { rating: r.rating, feedback: r.feedback })
      );
      return map;
    },
  });
};

export const useSubmitRatings = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (ratings: RatingInput[]) => {
      if (!user) throw new Error("Not authenticated");
      if (ratings.length === 0) return;
      const rows = ratings.map((r) => ({
        study_group_id: r.study_group_id,
        rater_id: user.id,
        rated_user_id: r.rated_user_id,
        rating: r.rating,
        feedback: r.feedback?.trim() || null,
      }));
      const { error } = await supabase
        .from("study_group_ratings")
        .upsert(rows, {
          onConflict: "study_group_id,rater_id,rated_user_id",
        });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my_ratings_for_group"] });
      qc.invalidateQueries({ queryKey: ["social_confidence"] });
      toast({ title: "Thanks for your feedback" });
    },
    onError: (e: any) =>
      toast({
        title: "Couldn't submit ratings",
        description: e?.message,
        variant: "destructive",
      }),
  });
};

export const useEndStudySession = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (groupId: string) => {
      const { error } = await supabase
        .from("study_groups")
        .update({ status: "completed", ended_at: new Date().toISOString() })
        .eq("id", groupId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["study_groups"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
      toast({
        title: "Session ended",
        description: "Participants can now rate each other.",
      });
    },
    onError: (e: any) =>
      toast({
        title: "Couldn't end session",
        description: e?.message,
        variant: "destructive",
      }),
  });
};
