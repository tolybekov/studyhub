import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Calendar, Clock, MapPin, Users, Crown, Pencil, Trash2, Sparkles, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  useJoinEvent,
  useLeaveEvent,
  useDeleteEvent,
  type EventWithMeta,
} from "@/hooks/useEvents";
import { formatTimeSlot } from "@/lib/dateUtils";
import { useUserSchedule, findConflict } from "@/hooks/useScheduleConflicts";
import { useToast } from "@/hooks/use-toast";
import { useMatchScore } from "@/hooks/useMatchScore";
import { useMatchExplanation } from "@/hooks/useMatchExplanation";
import { matchPillClasses, matchSurfaceClasses } from "@/lib/matching";
import AiScheduler from "./AiScheduler";

interface Props {
  event: EventWithMeta | null;
  open: boolean;
  onClose: () => void;
  onEdit: (e: EventWithMeta) => void;
}

const formatDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
};

const EventDetailDialog = ({ event, open, onClose, onEdit }: Props) => {
  const { user } = useAuth();
  const join = useJoinEvent();
  const leave = useLeaveEvent();
  const del = useDeleteEvent();
  const { data: schedule = [] } = useUserSchedule();
  const { toast } = useToast();
  const { score } = useMatchScore();

  const isHostUser = user?.id === event?.creator_id;
  const matchItem = event
    ? {
        id: event.id,
        kind: "event" as const,
        date: event.date,
        start_time: event.start_time,
        end_time: event.end_time,
        location: event.location,
        creator_id: event.creator_id,
      }
    : null;
  const match = matchItem ? score(matchItem) : null;
  const { data: aiExplain, isLoading: aiLoading } = useMatchExplanation(
    matchItem,
    !!event && open && !isHostUser
  );

  if (!event) return null;
  const isHost = user?.id === event.creator_id;

  const handleDelete = () => {
    if (confirm("Delete this event?")) {
      del.mutate(event.id, { onSuccess: () => onClose() });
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
      date: event.date,
      start_time: event.start_time,
      end_time: event.end_time,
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
    join.mutate(event.id);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-start justify-between gap-2 pr-6">
            <DialogTitle className="text-lg">{event.title}</DialogTitle>
            {isHost && (
              <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                <Crown className="w-3 h-3" /> Host
              </span>
            )}
          </div>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Calendar className="w-4 h-4 shrink-0" />
            <span>{formatDate(event.date)}</span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              {formatTimeSlot(event.start_time)} – {formatTimeSlot(event.end_time)}
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <MapPin className="w-4 h-4 shrink-0" />
            <span>{event.location || "TBD"}</span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Users className="w-4 h-4 shrink-0" />
            <span>{event.participant_count} attending</span>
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
            <p className="text-sm">{isHost ? "You are the host" : event.creator_name}</p>
          </div>

          {event.description && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">Description</p>
              <p className="text-sm whitespace-pre-wrap">{event.description}</p>
            </div>
          )}

          {isHost && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1.5">
                Joined students
              </p>
              {event.participants.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  No students have joined this event yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {event.participants.map((p) => (
                    <div
                      key={p.user_id}
                      className="flex items-center justify-between gap-2 p-2 rounded-md bg-secondary/40"
                    >
                      <p className="text-xs font-medium truncate">
                        {p.full_name || p.username}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        @{p.username}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <AiScheduler itemType="event" itemId={event.id} isHost={isHost} />

          <div className="pt-2 flex gap-2">
            {isHost ? (
              <>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    onClose();
                    onEdit(event);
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
            ) : event.user_has_joined ? (
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => leave.mutate(event.id)}
                disabled={leave.isPending}
              >
                Leave
              </Button>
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
      </DialogContent>
    </Dialog>
  );
};

export default EventDetailDialog;
