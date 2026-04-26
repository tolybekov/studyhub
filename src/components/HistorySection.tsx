import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Crown,
  Loader2,
  CheckCircle2,
  Star,
} from "lucide-react";
import { formatTimeSlot } from "@/lib/dateUtils";
import { useAuth } from "@/contexts/AuthContext";
import { usePastStudyGroups, usePastEvents } from "@/hooks/useHistory";
import RateParticipantsDialog from "@/components/RateParticipantsDialog";
import type { StudyGroupWithMeta } from "@/hooks/useStudyGroups";

const formatDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const HistorySection = () => {
  const { user } = useAuth();
  const { data: groups = [], isLoading: loadingGroups } = usePastStudyGroups();
  const { data: events = [], isLoading: loadingEvents } = usePastEvents();
  const [rating, setRating] = useState<StudyGroupWithMeta | null>(null);

  if (loadingGroups || loadingEvents) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (groups.length === 0 && events.length === 0) {
    return (
      <Card className="p-10 text-center">
        <Calendar className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">
          No past sessions yet. Your completed study groups and events will appear here.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {groups.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-foreground mb-3">
            Past study groups
          </h3>
          <div className="space-y-3">
            {groups.map((g) => {
              const isHost = g.creator_id === user?.id;
              const statusLabel =
                g.status === "completed" ? "Completed" : "Past";
              const canRate = g.total_to_rate > 0 && !g.fully_rated;
              return (
                <Card key={g.id} className="p-4">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-foreground">
                        {g.subject}
                        {g.topic ? ` — ${g.topic}` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {isHost ? (
                          <span className="inline-flex items-center gap-1">
                            <Crown className="w-3 h-3" /> You hosted
                          </span>
                        ) : (
                          <>Hosted by {g.creator_name}</>
                        )}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0 ${
                        g.status === "completed"
                          ? "bg-primary/10 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-muted-foreground mb-3">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-3 h-3" /> {formatDate(g.date)}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      {formatTimeSlot(g.start_time)} – {formatTimeSlot(g.end_time)}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3 h-3" /> {g.location}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Users className="w-3 h-3" /> {g.participant_count} participant
                      {g.participant_count === 1 ? "" : "s"}
                    </p>
                  </div>

                  {g.ended_at && (
                    <p className="text-[11px] text-muted-foreground mb-3">
                      Ended {new Date(g.ended_at).toLocaleString()}
                    </p>
                  )}

                  {g.total_to_rate === 0 ? (
                    <p className="text-xs text-muted-foreground italic">
                      No one else to rate.
                    </p>
                  ) : g.fully_rated ? (
                    <p className="inline-flex items-center gap-1.5 text-xs text-primary font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Rating submitted
                    </p>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-muted-foreground">
                        Rated {g.rated_count} of {g.total_to_rate}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRating(g)}
                        disabled={g.status !== "completed"}
                        title={
                          g.status !== "completed"
                            ? "Host hasn't ended the session yet"
                            : undefined
                        }
                      >
                        <Star className="w-3.5 h-3.5 mr-1.5" />
                        Rate participants
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {events.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-foreground mb-3">Past events</h3>
          <div className="space-y-3">
            {events.map((e) => {
              const isHost = e.creator_id === user?.id;
              return (
                <Card key={e.id} className="p-4">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-foreground">{e.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {isHost ? (
                          <span className="inline-flex items-center gap-1">
                            <Crown className="w-3 h-3" /> You hosted
                          </span>
                        ) : (
                          <>Hosted by {e.creator_name}</>
                        )}
                      </p>
                    </div>
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                      Past
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-3 h-3" /> {formatDate(e.date)}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      {formatTimeSlot(e.start_time)} – {formatTimeSlot(e.end_time)}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3 h-3" /> {e.location}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Users className="w-3 h-3" /> {e.participant_count} attended
                    </p>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <RateParticipantsDialog
        group={rating}
        open={!!rating}
        onClose={() => setRating(null)}
      />
    </div>
  );
};

export default HistorySection;
