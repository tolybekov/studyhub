import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface AgendaItem {
  start: string;
  end: string;
  title: string;
  description: string;
}

export interface AiScheduleJson {
  agenda: AgendaItem[];
  summary?: string;
}

export interface SavedAiSchedule {
  id: string;
  item_type: "study_group" | "event";
  item_id: string;
  creator_id: string;
  ai_provider: string;
  generated_text: string;
  generated_json: AiScheduleJson;
  generated_at: string;
}

export const useLatestAiSchedule = (
  itemType: "study_group" | "event" | null,
  itemId: string | null,
) => {
  return useQuery({
    queryKey: ["ai-schedule", itemType, itemId],
    enabled: !!itemType && !!itemId,
    queryFn: async (): Promise<SavedAiSchedule | null> => {
      const { data, error } = await supabase
        .from("ai_generated_schedules")
        .select("*")
        .eq("item_type", itemType!)
        .eq("item_id", itemId!)
        .order("generated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as SavedAiSchedule) ?? null;
    },
  });
};

export const useGenerateAiSchedule = () => {
  return useMutation({
    mutationFn: async (input: {
      item_type: "study_group" | "event";
      item_id: string;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "generate-ai-schedule",
        { body: input },
      );
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      return data as {
        generated_json: AiScheduleJson;
        generated_text: string;
        generated_at: string;
        ai_provider: string;
      };
    },
  });
};

export const useSaveAiSchedule = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      item_type: "study_group" | "event";
      item_id: string;
      generated_text: string;
      generated_json: AiScheduleJson;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "generate-ai-schedule",
        {
          body: {
            item_type: input.item_type,
            item_id: input.item_id,
            save: {
              generated_text: input.generated_text,
              generated_json: input.generated_json,
            },
          },
        },
      );
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({
        queryKey: ["ai-schedule", vars.item_type, vars.item_id],
      });
    },
  });
};
