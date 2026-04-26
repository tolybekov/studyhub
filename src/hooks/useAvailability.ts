import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export interface AvailabilityBlock {
  id: string;
  user_id: string;
  day_of_week: number; // 0=Sun … 6=Sat
  start_time: string; // HH:MM:SS
  end_time: string;
  preferred_location: string;
  created_at: string;
}

export type AvailabilityInput = Omit<AvailabilityBlock, "id" | "user_id" | "created_at">;

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAY_LABELS_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const useAvailability = (userId?: string) => {
  const { user } = useAuth();
  const target = userId ?? user?.id;
  return useQuery({
    queryKey: ["availability", target],
    enabled: !!target,
    queryFn: async (): Promise<AvailabilityBlock[]> => {
      if (!target) return [];
      const { data, error } = await supabase
        .from("profile_availability")
        .select("*")
        .eq("user_id", target)
        .order("day_of_week", { ascending: true })
        .order("start_time", { ascending: true });
      if (error) throw error;
      return (data ?? []) as AvailabilityBlock[];
    },
  });
};

export const useAddAvailability = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (input: AvailabilityInput) => {
      if (!user) throw new Error("Not authenticated");
      const { data, error } = await supabase
        .from("profile_availability")
        .insert({ ...input, user_id: user.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["availability"] });
      toast({ title: "Availability added" });
    },
    onError: (e: any) =>
      toast({ title: "Couldn't add", description: e?.message, variant: "destructive" }),
  });
};

export const useUpdateAvailability = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, ...patch }: AvailabilityInput & { id: string }) => {
      const { error } = await supabase
        .from("profile_availability")
        .update(patch)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["availability"] });
      toast({ title: "Updated" });
    },
    onError: (e: any) =>
      toast({ title: "Update failed", description: e?.message, variant: "destructive" }),
  });
};

export const useDeleteAvailability = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("profile_availability").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["availability"] });
      toast({ title: "Removed" });
    },
  });
};
