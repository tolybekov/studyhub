import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { triggerWaitlistNotify } from "@/hooks/useWaitlist";

export interface StudyGroup {
  id: string;
  creator_id: string;
  subject: string;
  topic: string;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:MM:SS
  end_time: string; // HH:MM:SS
  location: string;
  max_participants: number;
  description: string;
  created_at: string;
  status: "active" | "completed";
  ended_at: string | null;
}

export interface StudyGroupParticipant {
  user_id: string;
  full_name: string;
  username: string;
  major: string;
  class_level: string;
  preferred_study_style: string;
  bio: string;
}

export interface StudyGroupWithMeta extends StudyGroup {
  creator_name: string;
  creator_username: string;
  creator_bio: string;
  participant_count: number;
  user_has_joined: boolean;
  participants: StudyGroupParticipant[];
}

export const useStudyGroups = (startDate: string, endDate: string) => {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["study_groups", startDate, endDate, user?.id],
    enabled: !!user,
    queryFn: async (): Promise<StudyGroupWithMeta[]> => {
      const { data: groups, error } = await supabase
        .from("study_groups")
        .select("*")
        .gte("date", startDate)
        .lte("date", endDate)
        .order("start_time", { ascending: true });

      if (error) throw error;
      if (!groups || groups.length === 0) return [];

      const creatorIds = Array.from(new Set(groups.map((g) => g.creator_id)));
      const groupIds = groups.map((g) => g.id);

      const [{ data: parts }] = await Promise.all([
        supabase
          .from("study_group_participants")
          .select("group_id, user_id")
          .in("group_id", groupIds),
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

      return groups.map((g) => {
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
          user_has_joined: !!user && groupParts.some((p) => p.user_id === user.id),
          participants,
        };
      });
    },
  });
};

interface StudyGroupInput {
  subject: string;
  topic: string;
  date: string;
  start_time: string;
  end_time: string;
  location: string;
  max_participants: number;
  description: string;
}

export const useCreateStudyGroup = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: StudyGroupInput) => {
      if (!user) throw new Error("Not authenticated");
      const { data, error } = await supabase
        .from("study_groups")
        .insert({ ...input, creator_id: user.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["study_groups"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
      toast({ title: "Study group created" });
    },
    onError: (e: any) =>
      toast({
        title: "Couldn't create group",
        description: e?.message,
        variant: "destructive",
      }),
  });
};

export const useUpdateStudyGroup = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<StudyGroup> & { id: string }) => {
      const { data, error } = await supabase
        .from("study_groups")
        .update(patch)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["study_groups"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
      toast({ title: "Group updated" });
    },
    onError: (e: any) =>
      toast({ title: "Update failed", description: e?.message, variant: "destructive" }),
  });
};

export const useDeleteStudyGroup = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("study_groups").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["study_groups"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
      toast({ title: "Group deleted" });
    },
    onError: (e: any) =>
      toast({ title: "Delete failed", description: e?.message, variant: "destructive" }),
  });
};

export const useJoinStudyGroup = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (groupId: string) => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("study_group_participants")
        .insert({ group_id: groupId, user_id: user.id });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["study_groups"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
    },
    onError: (e: any) =>
      toast({ title: "Couldn't join", description: e?.message, variant: "destructive" }),
  });
};

export const useLeaveStudyGroup = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (groupId: string) => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("study_group_participants")
        .delete()
        .eq("group_id", groupId)
        .eq("user_id", user.id);
      if (error) throw error;
      return groupId;
    },
    onSuccess: (groupId) => {
      qc.invalidateQueries({ queryKey: ["study_groups"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
      qc.invalidateQueries({ queryKey: ["study_group_waitlist"] });
      // A spot may have opened — notify next person on waitlist
      void triggerWaitlistNotify(groupId);
    },
    onError: (e: any) =>
      toast({ title: "Couldn't leave", description: e?.message, variant: "destructive" }),
  });
};
