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
import {
  useCreateStudyGroup,
  useUpdateStudyGroup,
  type StudyGroup,
} from "@/hooks/useStudyGroups";
import { TIME_SLOTS, slotKey, timeToMinutes } from "@/lib/dateUtils";
import { useUserSchedule, findConflict } from "@/hooks/useScheduleConflicts";

interface Props {
  open: boolean;
  onClose: () => void;
  defaultDate: string;
  defaultTime?: string;
  editing?: StudyGroup | null;
}

const END_SLOTS = [...TIME_SLOTS, "18:00"];

const StudyGroupDialog = ({ open, onClose, defaultDate, defaultTime, editing }: Props) => {
  const create = useCreateStudyGroup();
  const update = useUpdateStudyGroup();
  const { data: schedule = [] } = useUserSchedule();

  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState(defaultTime ?? TIME_SLOTS[0]);
  const [endTime, setEndTime] = useState("");
  const [location, setLocation] = useState("");
  const [maxParticipants, setMaxParticipants] = useState(6);
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setSubject(editing.subject);
      setTopic(editing.topic);
      setDate(editing.date);
      setStartTime(slotKey(editing.start_time));
      setEndTime(slotKey(editing.end_time));
      setLocation(editing.location);
      setMaxParticipants(editing.max_participants);
      setDescription(editing.description);
    } else {
      const start = defaultTime ?? TIME_SLOTS[0];
      setSubject("");
      setTopic("");
      setDate(defaultDate);
      setStartTime(start);
      const startIdx = TIME_SLOTS.indexOf(start);
      setEndTime(END_SLOTS[startIdx + 1] ?? END_SLOTS[END_SLOTS.length - 1]);
      setLocation("");
      setMaxParticipants(6);
      setDescription("");
    }
  }, [open, editing, defaultDate, defaultTime]);

  const submitting = create.isPending || update.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      setError("End time must be after start time.");
      return;
    }
    const conflict = findConflict(schedule, {
      date,
      start_time: `${startTime}:00`,
      end_time: `${endTime}:00`,
      excludeId: editing?.id,
      excludeKind: "study_group",
    });
    if (conflict) {
      setError(
        "You already have an event or study group during this time."
      );
      return;
    }
    setError(null);
    const payload = {
      subject: subject.trim(),
      topic: topic.trim(),
      date,
      start_time: `${startTime}:00`,
      end_time: `${endTime}:00`,
      location: location.trim(),
      max_participants: Math.max(1, Number(maxParticipants) || 1),
      description: description.trim(),
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, ...payload });
      } else {
        await create.mutateAsync(payload);
      }
      onClose();
    } catch {
      // toast handled in hook
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit study group" : "Create study group"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="subject">Course / subject</Label>
            <Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} required placeholder="e.g. CS 201" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="topic">Topic</Label>
            <Input id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} required placeholder="e.g. Midterm review" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="date">Date</Label>
            <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="start">Start time</Label>
              <Input
                id="start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="end">End time</Label>
              <Input
                id="end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="space-y-1.5">
            <Label htmlFor="location">Location</Label>
            <Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} required placeholder="e.g. Library room 204" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="max">Max participants</Label>
            <Input
              id="max"
              type="number"
              min={1}
              max={50}
              value={maxParticipants}
              onChange={(e) => setMaxParticipants(Number(e.target.value))}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="desc">Description</Label>
            <Textarea
              id="desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="What will you cover?"
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editing ? "Save changes" : "Create group"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default StudyGroupDialog;
