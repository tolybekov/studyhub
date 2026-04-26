import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ManualScheduleBlock {
  id: string;
  item_type: "study_group" | "event";
  item_id: string;
  creator_id: string;
  start_time: string; // "HH:MM:SS" or "HH:MM"
  end_time: string;
  title: string;
  description: string;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface ManualBlockInput {
  start_time: string; // "HH:MM"
  end_time: string;
  title: string;
  description: string;
}

export const useManualSchedule = (
  itemType: "study_group" | "event" | null,
  itemId: string | null,
) =>
  useQuery({
    queryKey: ["manual-schedule", itemType, itemId],
    enabled: !!itemType && !!itemId,
    queryFn: async (): Promise<ManualScheduleBlock[]> => {
      const { data, error } = await supabase
        .from("manual_schedule_blocks")
        .select("*")
        .eq("item_type", itemType!)
        .eq("item_id", itemId!)
        .order("start_time", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ManualScheduleBlock[];
    },
  });

export const useCreateManualBlock = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      item_type: "study_group" | "event";
      item_id: string;
      creator_id: string;
      block: ManualBlockInput;
      position: number;
    }) => {
      const { data, error } = await supabase
        .from("manual_schedule_blocks")
        .insert({
          item_type: input.item_type,
          item_id: input.item_id,
          creator_id: input.creator_id,
          start_time: input.block.start_time,
          end_time: input.block.end_time,
          title: input.block.title,
          description: input.block.description,
          position: input.position,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({
        queryKey: ["manual-schedule", vars.item_type, vars.item_id],
      });
    },
  });
};

export const useUpdateManualBlock = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      item_type: "study_group" | "event";
      item_id: string;
      block: ManualBlockInput;
    }) => {
      const { error } = await supabase
        .from("manual_schedule_blocks")
        .update({
          start_time: input.block.start_time,
          end_time: input.block.end_time,
          title: input.block.title,
          description: input.block.description,
        })
        .eq("id", input.id);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({
        queryKey: ["manual-schedule", vars.item_type, vars.item_id],
      });
    },
  });
};

export const useDeleteManualBlock = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      item_type: "study_group" | "event";
      item_id: string;
    }) => {
      const { error } = await supabase
        .from("manual_schedule_blocks")
        .delete()
        .eq("id", input.id);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({
        queryKey: ["manual-schedule", vars.item_type, vars.item_id],
      });
    },
  });
};

// ---- Validation helpers ----

const toMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

export interface ValidateContext {
  /** session start "HH:MM" or "HH:MM:SS" */
  sessionStart: string;
  /** session end "HH:MM" or "HH:MM:SS" */
  sessionEnd: string;
  /** existing blocks in the schedule (from server) */
  existing: ManualScheduleBlock[];
  /** id being edited, so we exclude it from overlap checks */
  editingId?: string | null;
}

export const validateBlock = (
  block: ManualBlockInput,
  ctx: ValidateContext,
): string | null => {
  if (!block.title.trim()) return "Activity title is required.";
  if (!block.start_time || !block.end_time) return "Start and end time are required.";

  const s = toMin(block.start_time);
  const e = toMin(block.end_time);
  if (e <= s) return "End time must be after start time.";

  const sessionS = toMin(ctx.sessionStart.slice(0, 5));
  const sessionE = toMin(ctx.sessionEnd.slice(0, 5));
  if (s < sessionS || e > sessionE) {
    return `Block must stay within the session time (${ctx.sessionStart.slice(0, 5)}–${ctx.sessionEnd.slice(0, 5)}).`;
  }

  // Overlap check
  const overlap = ctx.existing
    .filter((b) => b.id !== ctx.editingId)
    .some((b) => {
      const bs = toMin(b.start_time.slice(0, 5));
      const be = toMin(b.end_time.slice(0, 5));
      return s < be && e > bs;
    });
  if (overlap) return "This block overlaps with another schedule block.";

  return null;
};
