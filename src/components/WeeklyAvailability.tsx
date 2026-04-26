import { useState } from "react";
import {
  useAvailability,
  useAddAvailability,
  useUpdateAvailability,
  useDeleteAvailability,
  DAY_LABELS,
  DAY_LABELS_LONG,
  type AvailabilityBlock,
} from "@/hooks/useAvailability";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, Pencil, Check, X, Loader2, Clock, MapPin } from "lucide-react";
import { formatTimeSlot, timeToMinutes } from "@/lib/dateUtils";

const WeeklyAvailability = () => {
  const { data: blocks = [], isLoading } = useAvailability();
  const add = useAddAvailability();
  const update = useUpdateAvailability();
  const remove = useDeleteAvailability();

  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const blocksByDay: AvailabilityBlock[][] = Array.from({ length: 7 }, () => []);
  for (const b of blocks) blocksByDay[b.day_of_week]?.push(b);

  if (isLoading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {DAY_LABELS_LONG.map((day, idx) => (
          <div key={day} className="border border-border rounded-lg p-3 bg-secondary/20">
            <p className="text-xs font-semibold text-foreground mb-2">{day}</p>
            {blocksByDay[idx].length === 0 ? (
              <p className="text-[11px] text-muted-foreground italic">No availability</p>
            ) : (
              <ul className="space-y-1.5">
                {blocksByDay[idx].map((b) =>
                  editingId === b.id ? (
                    <BlockEditor
                      key={b.id}
                      initial={b}
                      onCancel={() => setEditingId(null)}
                      onSave={async (input) => {
                        await update.mutateAsync({ id: b.id, ...input });
                        setEditingId(null);
                      }}
                      busy={update.isPending}
                    />
                  ) : (
                    <li
                      key={b.id}
                      className="flex items-start justify-between gap-2 text-xs bg-card border border-border rounded-md px-2 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1 font-medium">
                          <Clock className="w-3 h-3 text-muted-foreground" />
                          {formatTimeSlot(b.start_time)} – {formatTimeSlot(b.end_time)}
                        </p>
                        {b.preferred_location && (
                          <p className="flex items-center gap-1 text-muted-foreground mt-0.5 truncate">
                            <MapPin className="w-3 h-3" /> {b.preferred_location}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={() => setEditingId(b.id)}
                          className="p-1 text-muted-foreground hover:text-foreground"
                          aria-label="Edit"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => remove.mutate(b.id)}
                          className="p-1 text-muted-foreground hover:text-destructive-foreground"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </li>
                  )
                )}
              </ul>
            )}
          </div>
        ))}
      </div>

      {adding ? (
        <BlockEditor
          onCancel={() => setAdding(false)}
          onSave={async (input) => {
            await add.mutateAsync(input);
            setAdding(false);
          }}
          busy={add.isPending}
          fullForm
        />
      ) : (
        <Button onClick={() => setAdding(true)} variant="outline" className="w-full">
          <Plus className="w-4 h-4 mr-1.5" /> Add availability block
        </Button>
      )}
    </div>
  );
};

interface BlockEditorProps {
  initial?: AvailabilityBlock;
  onCancel: () => void;
  onSave: (input: {
    day_of_week: number;
    start_time: string;
    end_time: string;
    preferred_location: string;
  }) => Promise<void> | void;
  busy?: boolean;
  fullForm?: boolean;
}

const BlockEditor = ({ initial, onCancel, onSave, busy, fullForm }: BlockEditorProps) => {
  const [day, setDay] = useState(initial?.day_of_week ?? 1);
  const [start, setStart] = useState((initial?.start_time ?? "09:00").slice(0, 5));
  const [end, setEnd] = useState((initial?.end_time ?? "11:00").slice(0, 5));
  const [loc, setLoc] = useState(initial?.preferred_location ?? "");
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (timeToMinutes(end) <= timeToMinutes(start)) {
      setError("End time must be after start time.");
      return;
    }
    setError(null);
    await onSave({
      day_of_week: day,
      start_time: `${start}:00`,
      end_time: `${end}:00`,
      preferred_location: loc.trim(),
    });
  };

  return (
    <div className="border border-primary/40 rounded-lg p-3 bg-card space-y-2">
      {fullForm && (
        <div className="space-y-1">
          <Label className="text-xs">Day</Label>
          <Select value={String(day)} onValueChange={(v) => setDay(Number(v))}>
            <SelectTrigger className="h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DAY_LABELS_LONG.map((d, i) => (
                <SelectItem key={d} value={String(i)}>{d}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-xs">Start</Label>
          <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="h-9" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">End</Label>
          <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="h-9" />
        </div>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Preferred location</Label>
        <Input
          value={loc}
          onChange={(e) => setLoc(e.target.value)}
          placeholder="e.g. Library, Online"
          className="h-9"
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex gap-1.5 justify-end">
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          <X className="w-3.5 h-3.5 mr-1" /> Cancel
        </Button>
        <Button size="sm" onClick={handleSave} disabled={busy}>
          {busy ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Check className="w-3.5 h-3.5 mr-1" />}
          Save
        </Button>
      </div>
    </div>
  );
};

export default WeeklyAvailability;

// Tiny export to satisfy day labels usage in tooling
export { DAY_LABELS };
