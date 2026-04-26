import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Star } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import type { StudyGroupWithMeta } from "@/hooks/useStudyGroups";
import {
  useMyRatingsForGroup,
  useSubmitRatings,
  type RatingInput,
} from "@/hooks/useRatings";

interface Props {
  group: StudyGroupWithMeta | null;
  open: boolean;
  onClose: () => void;
}

interface Rateable {
  user_id: string;
  full_name: string;
  bio: string;
  is_host: boolean;
}

interface Draft {
  rating: number;
  feedback: string;
}

const StarRow = ({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) => (
  <div className="flex items-center gap-0.5">
    {[1, 2, 3, 4, 5].map((n) => (
      <button
        key={n}
        type="button"
        onClick={() => onChange(n)}
        className="p-0.5 hover:scale-110 transition-transform"
        aria-label={`${n} star${n === 1 ? "" : "s"}`}
      >
        <Star
          className={`w-5 h-5 ${
            n <= value
              ? "fill-amber-400 text-amber-400"
              : "text-muted-foreground/40"
          }`}
        />
      </button>
    ))}
  </div>
);

const RateParticipantsDialog = ({ group, open, onClose }: Props) => {
  const { user } = useAuth();
  const submit = useSubmitRatings();
  const { data: existing } = useMyRatingsForGroup(group?.id);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  useEffect(() => {
    if (!group || !open) return;
    const initial: Record<string, Draft> = {};
    const targets: Rateable[] = [];
    if (group.creator_id !== user?.id) {
      targets.push({
        user_id: group.creator_id,
        full_name: group.creator_name,
        bio: group.creator_bio,
        is_host: true,
      });
    }
    group.participants
      .filter((p) => p.user_id !== user?.id)
      .forEach((p) =>
        targets.push({
          user_id: p.user_id,
          full_name: p.full_name || p.username,
          bio: p.bio,
          is_host: false,
        })
      );
    targets.forEach((t) => {
      const ex = existing?.get(t.user_id);
      initial[t.user_id] = {
        rating: ex?.rating ?? 0,
        feedback: ex?.feedback ?? "",
      };
    });
    setDrafts(initial);
  }, [group, open, user?.id, existing]);

  if (!group) return null;

  const targets: Rateable[] = [];
  if (group.creator_id !== user?.id) {
    targets.push({
      user_id: group.creator_id,
      full_name: group.creator_name,
      bio: group.creator_bio,
      is_host: true,
    });
  }
  group.participants
    .filter((p) => p.user_id !== user?.id)
    .forEach((p) =>
      targets.push({
        user_id: p.user_id,
        full_name: p.full_name || p.username,
        bio: p.bio,
        is_host: false,
      })
    );

  const handleSubmit = () => {
    const payload: RatingInput[] = targets
      .filter((t) => {
        const d = drafts[t.user_id];
        if (!d || d.rating < 1) return false;
        const ex = existing?.get(t.user_id);
        // skip if unchanged
        if (
          ex &&
          ex.rating === d.rating &&
          (ex.feedback ?? "") === d.feedback.trim()
        )
          return false;
        return true;
      })
      .map((t) => ({
        study_group_id: group.id,
        rated_user_id: t.user_id,
        rating: drafts[t.user_id].rating,
        feedback: drafts[t.user_id].feedback,
      }));

    if (payload.length === 0) {
      onClose();
      return;
    }
    submit.mutate(payload, { onSuccess: () => onClose() });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>How was your study experience?</DialogTitle>
          <DialogDescription>
            Rate the people you studied with. Your ratings stay private.
          </DialogDescription>
        </DialogHeader>

        {targets.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">
            No one else to rate in this group.
          </p>
        ) : (
          <div className="space-y-3">
            {targets.map((t) => {
              const draft = drafts[t.user_id] ?? { rating: 0, feedback: "" };
              return (
                <div
                  key={t.user_id}
                  className="rounded-md border border-border p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {t.full_name}
                        {t.is_host && (
                          <span className="ml-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                            Host
                          </span>
                        )}
                      </p>
                      {t.bio && (
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                          "{t.bio}"
                        </p>
                      )}
                    </div>
                    <StarRow
                      value={draft.rating}
                      onChange={(r) =>
                        setDrafts((p) => ({
                          ...p,
                          [t.user_id]: { ...draft, rating: r },
                        }))
                      }
                    />
                  </div>
                  <Textarea
                    placeholder="Optional feedback (private)"
                    value={draft.feedback}
                    onChange={(e) =>
                      setDrafts((p) => ({
                        ...p,
                        [t.user_id]: { ...draft, feedback: e.target.value },
                      }))
                    }
                    rows={2}
                    className="text-xs"
                  />
                </div>
              );
            })}

            <div className="flex gap-2 pt-1">
              <Button
                variant="outline"
                className="flex-1"
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={handleSubmit}
                disabled={submit.isPending}
              >
                {submit.isPending ? "Submitting…" : "Submit ratings"}
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground italic text-center">
              Ratings help improve future Social Confidence estimates and stay private.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RateParticipantsDialog;
