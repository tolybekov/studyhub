import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export interface WaitlistEntry {
  id: string;
  group_id: string;
  user_id: string;
  notified_at: string | null;
  created_at: string;
}

export const useWaitlistForGroup = (groupId: string | undefined) => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["study_group_waitlist", groupId, user?.id],
    enabled: !!groupId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("study_group_waitlist")
        .select("id, group_id, user_id, notified_at, created_at")
        .eq("group_id", groupId!)
        .order("created_at", { ascending: true });
      if (error) throw error;
      const entries = (data ?? []) as WaitlistEntry[];
      const myIndex = user
        ? entries.findIndex((e) => e.user_id === user.id)
        : -1;
      return {
        entries,
        count: entries.length,
        userOnWaitlist: myIndex >= 0,
        userPosition: myIndex >= 0 ? myIndex + 1 : null,
      };
    },
  });
};

export const useJoinWaitlist = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (groupId: string) => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("study_group_waitlist")
        .insert({ group_id: groupId, user_id: user.id });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["study_group_waitlist"] });
      toast({
        title: "You're on the waitlist",
        description: "You'll be notified when a spot becomes available.",
      });
    },
    onError: (e: any) =>
      toast({
        title: "Couldn't join waitlist",
        description: e?.message,
        variant: "destructive",
      }),
  });
};

export const useLeaveWaitlist = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (groupId: string) => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("study_group_waitlist")
        .delete()
        .eq("group_id", groupId)
        .eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["study_group_waitlist"] });
      toast({ title: "Removed from waitlist" });
    },
    onError: (e: any) =>
      toast({
        title: "Couldn't leave waitlist",
        description: e?.message,
        variant: "destructive",
      }),
  });
};

/** Fire-and-forget call to the notify-waitlist edge function. */
export const triggerWaitlistNotify = async (groupId: string) => {
  try {
    await supabase.functions.invoke("notify-waitlist", {
      body: { group_id: groupId },
    });
  } catch (err) {
    console.warn("notify-waitlist invoke failed", err);
  }
};
