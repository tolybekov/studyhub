import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2, RefreshCw, Save, Clock } from "lucide-react";
import {
  useGenerateAiSchedule,
  useLatestAiSchedule,
  useSaveAiSchedule,
  type AiScheduleJson,
} from "@/hooks/useAiSchedule";
import { useToast } from "@/hooks/use-toast";

interface Props {
  itemType: "study_group" | "event";
  itemId: string;
  isHost: boolean;
}

const formatTimestamp = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const AiScheduler = ({ itemType, itemId, isHost }: Props) => {
  const { toast } = useToast();
  const { data: saved, isLoading } = useLatestAiSchedule(itemType, itemId);
  const generate = useGenerateAiSchedule();
  const save = useSaveAiSchedule();

  const [draft, setDraft] = useState<{
    json: AiScheduleJson;
    text: string;
    at: string;
    provider: string;
  } | null>(null);

  // Show saved by default if no fresh draft
  useEffect(() => {
    if (saved && !draft) {
      setDraft({
        json: saved.generated_json,
        text: saved.generated_text,
        at: saved.generated_at,
        provider: saved.ai_provider,
      });
    }
  }, [saved, draft]);

  const handleGenerate = async () => {
    try {
      const res = await generate.mutateAsync({ item_type: itemType, item_id: itemId });
      setDraft({
        json: res.generated_json,
        text: res.generated_text,
        at: res.generated_at,
        provider: res.ai_provider,
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "AI scheduler is temporarily unavailable.";
      toast({ title: "AI error", description: msg, variant: "destructive" });
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    try {
      await save.mutateAsync({
        item_type: itemType,
        item_id: itemId,
        generated_text: draft.text,
        generated_json: draft.json,
      });
      toast({ title: "Schedule saved" });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Could not save schedule.";
      toast({ title: "Save failed", description: msg, variant: "destructive" });
    }
  };

  const isDirty = !!draft && (!saved || saved.generated_at !== draft.at);

  // Non-host: render nothing while loading or when no saved schedule exists.
  if (!isHost) {
    if (isLoading || !saved) return null;
    return (
      <div className="border-t pt-3 mt-1">
        <p className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1.5 mb-2">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          AI Generated Schedule
        </p>
        <ScheduleView
          json={saved.generated_json}
          provider={saved.ai_provider}
          at={saved.generated_at}
        />
      </div>
    );
  }

  // Host view (full controls)
  return (
    <div className="border-t pt-3 mt-1">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          AI Generated Schedule
        </p>
        {!draft && (
          <Button
            size="sm"
            onClick={handleGenerate}
            disabled={generate.isPending}
          >
            {generate.isPending ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Generating…
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" /> Generate AI Schedule
              </>
            )}
          </Button>
        )}
      </div>

      {generate.isPending && !draft && (
        <p className="text-xs text-muted-foreground italic">Generating schedule…</p>
      )}

      {!draft && !generate.isPending && (
        <p className="text-xs text-muted-foreground italic">
          No AI schedule generated yet.
        </p>
      )}

      {draft && (
        <div className="space-y-2">
          <ScheduleView json={draft.json} provider={draft.provider} at={draft.at} />

          <div className="flex gap-2 pt-1">
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              onClick={handleGenerate}
              disabled={generate.isPending}
            >
              {generate.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Regenerate
            </Button>
            <Button
              size="sm"
              className="flex-1"
              onClick={handleSave}
              disabled={save.isPending || !isDirty}
            >
              {save.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {isDirty ? "Save Schedule" : "Saved"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

const ScheduleView = ({
  json,
  provider,
  at,
}: {
  json: AiScheduleJson;
  provider: string;
  at: string;
}) => (
  <div className="space-y-2">
    {json.agenda?.length ? (
      <div className="space-y-1.5">
        {json.agenda.map((item, idx) => (
          <div key={idx} className="rounded-md border bg-secondary/30 p-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-primary mb-0.5">
              <Clock className="w-3 h-3" />
              {item.start} – {item.end}
            </div>
            <p className="text-xs font-semibold">{item.title}</p>
            {item.description && (
              <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">
                {item.description}
              </p>
            )}
          </div>
        ))}
      </div>
    ) : (
      <p className="text-xs text-muted-foreground italic">No agenda items.</p>
    )}

    {json.summary && (
      <p className="text-[11px] text-muted-foreground italic leading-relaxed">
        {json.summary}
      </p>
    )}

    <div className="text-[10px] text-muted-foreground border-t pt-1.5 leading-relaxed">
      <p>Generated by {provider} AI based on this event's description.</p>
      <p>{formatTimestamp(at)} · AI provider: {provider}</p>
    </div>
  </div>
);

export default AiScheduler;
