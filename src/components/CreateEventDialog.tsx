import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { useCreateEvent, useUpdateEvent, type EventWithMeta } from "@/hooks/useEvents";
import { todayYMD, timeToMinutes, slotKey } from "@/lib/dateUtils";
import { useUserSchedule, findConflict } from "@/hooks/useScheduleConflicts";

interface Props {
  open: boolean;
  onClose: () => void;
  editing?: EventWithMeta | null;
}

const EventDialog = ({ open, onClose, editing }: Props) => {
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const { data: schedule = [] } = useUserSchedule();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayYMD());
  const [startTime, setStartTime] = useState("18:00");
  const [endTime, setEndTime] = useState("19:00");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setTitle(editing.title);
      setDate(editing.date);
      setStartTime(slotKey(editing.start_time));
      setEndTime(slotKey(editing.end_time));
      setLocation(editing.location);
      setDescription(editing.description);
    } else {
      setTitle("");
      setDate(todayYMD());
      setStartTime("18:00");
      setEndTime("19:00");
      setLocation("");
      setDescription("");
    }
  }, [open, editing]);

  const submitting = create.isPending || update.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startTime || !endTime) {
      setError("Start time and end time are required.");
      return;
    }
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      setError("End time must be after start time.");
      return;
    }
    const start_time = startTime.length === 5 ? `${startTime}:00` : startTime;
    const end_time = endTime.length === 5 ? `${endTime}:00` : endTime;
    const conflict = findConflict(schedule, {
      date,
      start_time,
      end_time,
      excludeId: editing?.id,
      excludeKind: "event",
    });
    if (conflict) {
      setError("You already have an event or study group during this time.");
      return;
    }
    setError(null);
    const payload = {
      title: title.trim(),
      date,
      start_time,
      end_time,
      location: location.trim(),
      description: description.trim(),
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, ...payload });
      } else {
        await create.mutateAsync(payload);
      }
      onClose();
    } catch {}
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit event" : "Create event"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="ev-title">Title</Label>
            <Input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-date">Date</Label>
            <Input id="ev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ev-start">Start time</Label>
              <Input id="ev-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-end">End time</Label>
              <Input id="ev-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            </div>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="space-y-1.5">
            <Label htmlFor="ev-loc">Location</Label>
            <Input id="ev-loc" value={location} onChange={(e) => setLocation(e.target.value)} required />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-desc">Description</Label>
            <Textarea id="ev-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editing ? "Save changes" : "Create event"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EventDialog;
