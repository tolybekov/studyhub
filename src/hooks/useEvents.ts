import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export interface AppEvent {
  id: string;
  creator_id: string;
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  location: string;
  description: string;
  created_at: string;
}

export interface EventParticipant {
  user_id: string;
  full_name: string;
  username: string;
}

export interface EventWithMeta extends AppEvent {
  creator_name: string;
  participant_count: number;
  user_has_joined: boolean;
  participants: EventParticipant[];
}

export const useEvents = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["events", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<EventWithMeta[]> => {
      const { data: events, error } = await supabase
        .from("events")
        .select("*")
        .order("date", { ascending: true })
        .order("start_time", { ascending: true });
      if (error) throw error;
      if (!events?.length) return [];

      const creatorIds = Array.from(new Set(events.map((e) => e.creator_id)));
      const eventIds = events.map((e) => e.id);

      const [{ data: parts }] = await Promise.all([
        supabase.from("event_participants").select("event_id, user_id").in("event_id", eventIds),
      ]);

      const participantUserIds = Array.from(new Set((parts ?? []).map((p) => p.user_id)));
      const allUserIds = Array.from(new Set([...creatorIds, ...participantUserIds]));

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, username")
        .in("id", allUserIds);

      const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
      return events.map((e) => {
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
          user_has_joined: !!user && ep.some((p) => p.user_id === user.id),
          participants,
        };
      });
    },
  });
};

interface EventInput {
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  location: string;
  description: string;
}

export const useCreateEvent = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (input: EventInput) => {
      if (!user) throw new Error("Not authenticated");
      const { data, error } = await supabase
        .from("events")
        .insert({ ...input, creator_id: user.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
      toast({ title: "Event created" });
    },
    onError: (e: any) =>
      toast({ title: "Couldn't create event", description: e?.message, variant: "destructive" }),
  });
};

export const useUpdateEvent = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<AppEvent> & { id: string }) => {
      const { data, error } = await supabase
        .from("events")
        .update(patch)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
      toast({ title: "Event updated" });
    },
    onError: (e: any) =>
      toast({ title: "Update failed", description: e?.message, variant: "destructive" }),
  });
};

export const useDeleteEvent = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("events").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
      toast({ title: "Event deleted" });
    },
  });
};


export const useJoinEvent = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (eventId: string) => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("event_participants")
        .insert({ event_id: eventId, user_id: user.id });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
    },
    onError: (e: any) =>
      toast({ title: "Couldn't join", description: e?.message, variant: "destructive" }),
  });
};

export const useLeaveEvent = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (eventId: string) => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("event_participants")
        .delete()
        .eq("event_id", eventId)
        .eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: ["user_schedule"] });
    },
  });
};
