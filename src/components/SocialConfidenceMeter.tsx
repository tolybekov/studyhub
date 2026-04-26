import { Loader2, Sparkles, ShieldAlert } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { useSocialConfidence } from "@/hooks/useSocialConfidence";

interface Props {
  groupId: string | undefined;
  enabled: boolean;
}

const labelTone = (label: string) => {
  if (label === "High Comfort") return "text-emerald-600 dark:text-emerald-400";
  if (label === "Moderate Comfort") return "text-amber-600 dark:text-amber-400";
  return "text-rose-600 dark:text-rose-400";
};

const SocialConfidenceMeter = ({ groupId, enabled }: Props) => {
  const { data, isLoading, isError } = useSocialConfidence(groupId, enabled);

  return (
    <div className="rounded-md border border-border bg-secondary/30 p-3 space-y-2">
      <div className="flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-primary" />
        <p className="text-xs font-semibold">Social Confidence Meter</p>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
          <Loader2 className="w-3 h-3 animate-spin" />
          Calculating social confidence…
        </div>
      ) : isError || !data ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
          <ShieldAlert className="w-3 h-3" />
          Couldn't estimate right now.
        </div>
      ) : (
        <>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold tabular-nums">
              {data.confidence_score}%
            </span>
            <span className={`text-xs font-medium ${labelTone(data.comfort_label)}`}>
              {data.comfort_label}
            </span>
          </div>
          <Progress value={data.confidence_score} className="h-2" />
          <p className="text-xs text-foreground/80 leading-relaxed">
            {data.explanation}
          </p>
          <p className="text-[10px] text-muted-foreground italic">
            AI estimate only — choose what feels right for you.
          </p>
        </>
      )}
    </div>
  );
};

export default SocialConfidenceMeter;
