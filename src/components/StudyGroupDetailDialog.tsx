import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Crown,
  Pencil,
  Trash2,
  User,
  CheckCircle2,
  Star,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  useJoinStudyGroup,
  useLeaveStudyGroup,
  useDeleteStudyGroup,
  type StudyGroupWithMeta,
} from "@/hooks/useStudyGroups";
import { formatTimeSlot, ymdToLabelParts, todayYMD } from "@/lib/dateUtils";
import { useUserSchedule, findConflict } from "@/hooks/useScheduleConflicts";
import { useToast } from "@/hooks/use-toast";
import ParticipantProfileDialog from "./ParticipantProfileDialog";
import AiScheduler from "./AiScheduler";
import { useMatchScore } from "@/hooks/useMatchScore";
import { useMatchExplanation } from "@/hooks/useMatchExplanation";
import { matchPillClasses, matchSurfaceClasses } from "@/lib/matching";
import { Sparkles, Loader2, BellRing } from "lucide-react";
import {
  useWaitlistForGroup,
  useJoinWaitlist,
  useLeaveWaitlist,
} from "@/hooks/useWaitlist";
import SocialConfidenceMeter from "./SocialConfidenceMeter";
import { useEndStudySession } from "@/hooks/useRatings";
import RateParticipantsDialog from "./RateParticipantsDialog";

interface Props {
  group: StudyGroupWithMeta | null;
  open: boolean;
  onClose: () => void;
  onEdit: (g: StudyGroupWithMeta) => void;
}

const StudyGroupDetailDialog = ({ group, open, onClose, onEdit }: Props) => {
  const { user } = useAuth();
  const join = useJoinStudyGroup();
  const leave = useLeaveStudyGroup();
  const del = useDeleteStudyGroup();
  const joinWaitlist = useJoinWaitlist();
  const leaveWaitlist = useLeaveWaitlist();
  const { data: waitlist } = useWaitlistForGroup(group?.id);
  const { data: schedule = [] } = useUserSchedule();
  const { toast } = useToast();
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [rateOpen, setRateOpen] = useState(false);
  const endSession = useEndStudySession();
  const { score } = useMatchScore();

  const matchItem = group
    ? {
        id: group.id,
        kind: "study_group" as const,
        date: group.date,
        start_time: group.start_time,
        end_time: group.end_time,
        location: group.location,
        creator_id: group.creator_id,
      }
    : null;
  const isHostUser = user?.id === group?.creator_id;
  const match = matchItem ? score(matchItem) : null;
  const { data: aiExplain, isLoading: aiLoading } = useMatchExplanation(
    matchItem,
    !!group && open && !isHostUser
  );

  if (!group) return null;

  const isHost = user?.id === group.creator_id;
  const isFull = group.participant_count >= group.max_participants;
  const { primary, secondary } = ymdToLabelParts(group.date, todayYMD());

  const handleDelete = () => {
    if (confirm("Delete this study group?")) {
      del.mutate(group.id, { onSuccess: () => onClose() });
    }
  };

  const handleJoin = () => {
    if (match?.color === "red") {
      toast({
        title: "Time conflict",
        description: match.explanation,
        variant: "destructive",
      });
      return;
    }
    const conflict = findConflict(schedule, {
      date: group.date,
      start_time: group.start_time,
      end_time: group.end_time,
    });
    if (conflict) {
      toast({
        title: "Schedule conflict",
        description:
          "This time conflicts with another event or study group you are hosting or attending.",
        variant: "destructive",
      });
      return;
    }
    join.mutate(group.id);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
        <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-start justify-between gap-2 pr-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-primary">{group.subject}</p>
                <DialogTitle className="text-lg">{group.topic}</DialogTitle>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                {isHost && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                    <Crown className="w-3 h-3" /> Host
                  </span>
                )}
                {group.status === "completed" && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                    <CheckCircle2 className="w-3 h-3" /> Completed
                  </span>
                )}
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Calendar className="w-4 h-4 shrink-0" />
              <span>
                {primary} · {secondary}
              </span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {formatTimeSlot(group.start_time)} – {formatTimeSlot(group.end_time)}
              </span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="w-4 h-4 shrink-0" />
              <span>{group.location || "TBD"}</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Users className="w-4 h-4 shrink-0" />
              <span>
                {group.participant_count} / {group.max_participants} joined
              </span>
            </div>

            {match && !isHost && (
              <div className={`rounded-md border p-3 ${matchSurfaceClasses(match.color)}`}>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded ${matchPillClasses(match.color)}`}>
                    <Sparkles className="w-3 h-3" /> {match.label}
                  </span>
                </div>
                <p className="text-xs text-foreground/80 leading-relaxed">
                  {aiLoading ? (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Loader2 className="w-3 h-3 animate-spin" /> Analyzing match…
                    </span>
                  ) : (
                    aiExplain?.explanation ?? match.explanation
                  )}
                </p>
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">Host</p>
              <div className="p-2 rounded-md bg-secondary/40">
                <p className="text-sm font-medium">
                  {isHost ? "You are the host" : group.creator_name}
                </p>
                {!isHost && group.creator_bio && (
                  <p className="text-xs text-muted-foreground mt-0.5 whitespace-pre-wrap">
                    "{group.creator_bio}"
                  </p>
                )}
              </div>
            </div>

            {group.description && (
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">
                  Description
                </p>
                <p className="text-sm whitespace-pre-wrap">{group.description}</p>
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1.5">
                Group Members
              </p>
              {group.participants.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  No one has joined yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {group.participants.map((p) => (
                    <div
                      key={p.user_id}
                      className="flex items-start justify-between gap-2 p-2 rounded-md bg-secondary/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">
                          {p.full_name || p.username}
                        </p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {[p.major, p.class_level, p.preferred_study_style]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                        {p.bio && (
                          <p className="text-[11px] text-foreground/70 mt-1 line-clamp-2">
                            "{p.bio}"
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => setProfileUserId(p.user_id)}
                        className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5 shrink-0 mt-0.5"
                      >
                        <User className="w-3 h-3" /> View
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!isHost && !group.user_has_joined && group.status !== "completed" && (
              <SocialConfidenceMeter
                groupId={group.id}
                enabled={open && !!group.id}
              />
            )}

            <AiScheduler itemType="study_group" itemId={group.id} isHost={isHost} />

            <div className="pt-2 flex flex-col gap-2">
              {/* Completed-group rating actions (host or member) */}
              {group.status === "completed" &&
                (isHost || group.user_has_joined) && (
                  <Button
                    variant="default"
                    className="w-full"
                    onClick={() => setRateOpen(true)}
                  >
                    <Star className="w-4 h-4 mr-1.5" />
                    Rate participants
                  </Button>
                )}

              <div className="flex gap-2">
                {isHost ? (
                  <>
                    {group.status === "active" && (
                      <Button
                        variant="default"
                        className="flex-1"
                        onClick={() => {
                          if (confirm("End this session? Joining will be locked and ratings will open.")) {
                            endSession.mutate(group.id);
                          }
                        }}
                        disabled={endSession.isPending}
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1.5" />
                        End Session
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      className={group.status === "active" ? "" : "flex-1"}
                      onClick={() => {
                        onClose();
                        onEdit(group);
                      }}
                    >
                      <Pencil className="w-4 h-4 mr-1.5" /> Edit
                    </Button>
                    <Button
                      variant="outline"
                      className="text-destructive-foreground hover:bg-destructive/10"
                      onClick={handleDelete}
                      disabled={del.isPending}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </>
                ) : group.user_has_joined ? (
                  group.status === "completed" ? null : (
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => leave.mutate(group.id)}
                      disabled={leave.isPending}
                    >
                      Leave
                    </Button>
                  )
                ) : group.status === "completed" ? (
                  <p className="text-xs text-muted-foreground italic flex-1 text-center py-2">
                    This session has ended.
                  </p>
                ) : isFull ? (
                  waitlist?.userOnWaitlist ? (
                    <div className="flex-1 flex flex-col gap-1">
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => leaveWaitlist.mutate(group.id)}
                        disabled={leaveWaitlist.isPending}
                      >
                        <BellRing className="w-4 h-4 mr-1.5" />
                        On waitlist · Cancel
                      </Button>
                      {waitlist.userPosition && (
                        <p className="text-[11px] text-muted-foreground text-center">
                          You are #{waitlist.userPosition} in line
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col gap-1">
                      <Button
                        className="w-full"
                        onClick={() => joinWaitlist.mutate(group.id)}
                        disabled={joinWaitlist.isPending || match?.color === "red"}
                      >
                        <BellRing className="w-4 h-4 mr-1.5" />
                        {match?.color === "red" ? "Conflict — can't join" : "Notify Me"}
                      </Button>
                      {(waitlist?.count ?? 0) > 0 && (
                        <p className="text-[11px] text-muted-foreground text-center">
                          {waitlist!.count} on waitlist
                        </p>
                      )}
                    </div>
                  )
                ) : (
                  <Button
                    className="flex-1"
                    onClick={handleJoin}
                    disabled={join.isPending || match?.color === "red"}
                  >
                    {match?.color === "red" ? "Conflict — can't join" : "Join"}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ParticipantProfileDialog
        userId={profileUserId}
        open={!!profileUserId}
        onClose={() => setProfileUserId(null)}
      />

      <RateParticipantsDialog
        group={group}
        open={rateOpen}
        onClose={() => setRateOpen(false)}
      />
    </>
  );
};

export default StudyGroupDetailDialog;
