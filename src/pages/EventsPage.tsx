import { useState } from "react";
import { useEvents, useJoinEvent, useLeaveEvent, useDeleteEvent, type EventWithMeta } from "@/hooks/useEvents";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Calendar, MapPin, Users, Plus, Search, Crown, Loader2, Trash2, Clock, Pencil } from "lucide-react";
import EventDialog from "@/components/CreateEventDialog";
import EventDetailDialog from "@/components/EventDetailDialog";
import { formatTimeSlot } from "@/lib/dateUtils";
import { useUserSchedule, findConflict } from "@/hooks/useScheduleConflicts";
import { useToast } from "@/hooks/use-toast";
import { useMatchScore } from "@/hooks/useMatchScore";
import { matchPillClasses, matchSurfaceClasses } from "@/lib/matching";
import { Sparkles } from "lucide-react";


const formatDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};

const EventsPage = () => {
  const { user } = useAuth();
  const { data: events = [], isLoading } = useEvents();
  const join = useJoinEvent();
  const leave = useLeaveEvent();
  const del = useDeleteEvent();
  const { data: schedule = [] } = useUserSchedule();
  const { toast } = useToast();
  const { score } = useMatchScore();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<EventWithMeta | null>(null);
  const [detail, setDetail] = useState<EventWithMeta | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (e: EventWithMeta) => {
    setEditing(e);
    setDialogOpen(true);
  };
  const handleJoin = (e: EventWithMeta, stop?: React.MouseEvent) => {
    stop?.stopPropagation();
    const conflict = findConflict(schedule, {
      date: e.date,
      start_time: e.start_time,
      end_time: e.end_time,
    });
    if (conflict) {
      toast({
        title: "Schedule conflict",
        description:
          "You already joined another event or study group during this time.",
        variant: "destructive",
      });
      return;
    }
    join.mutate(e.id);
  };


  // Hide past events — they live in Profile → History.
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();
  const upcoming = events.filter((e) => {
    if (e.date < todayStr) return false;
    if (e.date > todayStr) return true;
    const [h, m] = e.end_time.split(":").map(Number);
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes() < h * 60 + (m || 0);
  });

  const filtered = search && query.trim()
    ? upcoming.filter((e) => {
        const q = query.toLowerCase();
        return (
          e.title.toLowerCase().includes(q) ||
          e.location.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q)
        );
      })
    : upcoming;

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Events</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Campus events, club meetups, study marathons, and more.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        <Button
          variant={search ? "default" : "outline"}
          className="h-12 justify-start gap-3"
          onClick={() => setSearch((s) => !s)}
        >
          <Search className="w-4 h-4" />
          <span>Find event</span>
        </Button>
        <Button className="h-12 justify-start gap-3" onClick={openCreate}>
          <Plus className="w-4 h-4" />
          <span>Create event</span>
        </Button>
      </div>

      {search && (
        <div className="mb-6">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events by title, location, or description…"
            className="w-full h-11 px-4 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            autoFocus
          />
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <Calendar className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">
            {search && query
              ? "No events match your search."
              : "No events yet. Be the first to create one!"}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((e) => {
            const isHost = user?.id === e.creator_id;
            const match = score({
              id: e.id,
              kind: "event",
              date: e.date,
              start_time: e.start_time,
              end_time: e.end_time,
              location: e.location,
              creator_id: e.creator_id,
            });
            return (
              <Card
                key={e.id}
                className={`p-5 hover:shadow-md transition-shadow cursor-pointer border-2 ${matchSurfaceClasses(match.color)}`}
                onClick={() => setDetail(e)}
              >
                <div className="flex items-start justify-between gap-3 mb-2">
                  <h3 className="font-semibold text-foreground">{e.title}</h3>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isHost && (
                      <span className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded ${matchPillClasses(match.color)}`}>
                        <Sparkles className="w-3 h-3" /> {match.label}
                      </span>
                    )}
                    {isHost && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                        <Crown className="w-3 h-3" /> Host
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 text-sm text-muted-foreground mb-3">
                  <p className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5" />
                    {formatDate(e.date)}
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5" />
                    {formatTimeSlot(e.start_time)} – {formatTimeSlot(e.end_time)}
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5" />
                    {e.location}
                  </p>
                  <p className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5" />
                    {e.participant_count} attending
                  </p>
                </div>

                {e.description && (
                  <p className="text-sm text-foreground/80 mb-3 line-clamp-3">{e.description}</p>
                )}

                <p className="text-xs text-muted-foreground mb-3">
                  {isHost ? "You are the host" : `Hosted by ${e.creator_name}`}
                </p>

                {isHost ? (
                  <div className="flex gap-2" onClick={(ev) => ev.stopPropagation()}>
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => openEdit(e)}
                    >
                      <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive-foreground hover:bg-destructive/10"
                      onClick={() => confirm("Delete this event?") && del.mutate(e.id)}
                      aria-label="Delete event"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : e.user_has_joined ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      leave.mutate(e.id);
                    }}
                  >
                    Leave
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={(ev) => handleJoin(e, ev)}
                  >
                    Join
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <EventDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        editing={editing}
      />

      <EventDetailDialog
        event={detail}
        open={!!detail}
        onClose={() => setDetail(null)}
        onEdit={openEdit}
      />

    </div>
  );
};

export default EventsPage;
