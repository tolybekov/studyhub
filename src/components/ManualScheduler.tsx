import { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Clock, ListChecks, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  useManualSchedule,
  useCreateManualBlock,
  useUpdateManualBlock,
  useDeleteManualBlock,
  validateBlock,
  type ManualScheduleBlock,
  type ManualBlockInput,
} from "@/hooks/useManualSchedule";
import { formatTimeSlot } from "@/lib/dateUtils";

interface Props {
  itemType: "study_group" | "event";
  itemId: string;
  isHost: boolean;
  /** Session start time, "HH:MM" or "HH:MM:SS" */
  sessionStart: string;
  /** Session end time, "HH:MM" or "HH:MM:SS" */
  sessionEnd: string;
}

const trimToHHMM = (t: string) => t.slice(0, 5);

const ManualScheduler = ({
  itemType,
  itemId,
  isHost,
  sessionStart,
  sessionEnd,
}: Props) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: blocks = [], isLoading } = useManualSchedule(itemType, itemId);
  const create = useCreateManualBlock();
  const update = useUpdateManualBlock();
  const del = useDeleteManualBlock();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ManualScheduleBlock | null>(null);
  const [form, setForm] = useState<ManualBlockInput>({
    start_time: trimToHHMM(sessionStart),
    end_time: trimToHHMM(sessionStart),
    title: "",
    description: "",
  });

  const sortedBlocks = useMemo(
    () =>
      [...blocks].sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [blocks],
  );

  const openCreate = () => {
    setEditing(null);
    setForm({
      start_time: trimToHHMM(sessionStart),
      end_time: trimToHHMM(sessionEnd),
      title: "",
      description: "",
    });
    setOpen(true);
  };

  const openEdit = (b: ManualScheduleBlock) => {
    setEditing(b);
    setForm({
      start_time: trimToHHMM(b.start_time),
      end_time: trimToHHMM(b.end_time),
      title: b.title,
      description: b.description ?? "",
    });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!user) return;
    const err = validateBlock(form, {
      sessionStart,
      sessionEnd,
      existing: blocks,
      editingId: editing?.id ?? null,
    });
    if (err) {
      toast({ title: "Invalid block", description: err, variant: "destructive" });
      return;
    }
    try {
      if (editing) {
        await update.mutateAsync({
          id: editing.id,
          item_type: itemType,
          item_id: itemId,
          block: form,
        });
        toast({ title: "Block updated" });
      } else {
        await create.mutateAsync({
          item_type: itemType,
          item_id: itemId,
          creator_id: user.id,
          block: form,
          position: blocks.length,
        });
        toast({ title: "Block added" });
      }
      setOpen(false);
    } catch (e) {
      toast({
        title: "Save failed",
        description: (e as Error).message,
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (b: ManualScheduleBlock) => {
    if (!confirm("Delete this schedule block?")) return;
    try {
      await del.mutateAsync({ id: b.id, item_type: itemType, item_id: itemId });
    } catch (e) {
      toast({
        title: "Delete failed",
        description: (e as Error).message,
        variant: "destructive",
      });
    }
  };

  // Non-host with no blocks → show nothing.
  if (!isHost && sortedBlocks.length === 0) return null;

  return (
    <div className="border-t pt-3 mt-1">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1.5">
          <ListChecks className="w-3.5 h-3.5 text-primary" />
          Manual Schedule
        </p>
        {isHost && (
          <Button size="sm" variant="outline" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" /> Add Manual Schedule
          </Button>
        )}
      </div>

      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
      ) : sortedBlocks.length === 0 ? (
        <p className="text-xs text-muted-foreground italic">
          No manual schedule blocks yet.
        </p>
      ) : (
        <div className="space-y-1.5">
          {sortedBlocks.map((b) => (
            <div
              key={b.id}
              className="rounded-md border bg-secondary/30 p-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-primary mb-0.5">
                    <Clock className="w-3 h-3" />
                    {formatTimeSlot(trimToHHMM(b.start_time))} –{" "}
                    {formatTimeSlot(trimToHHMM(b.end_time))}
                  </div>
                  <p className="text-xs font-semibold">{b.title}</p>
                  {b.description && (
                    <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5 whitespace-pre-wrap">
                      {b.description}
                    </p>
                  )}
                </div>
                {isHost && (
                  <div className="flex gap-1 shrink-0">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={() => openEdit(b)}
                      aria-label="Edit block"
                    >
                      <Pencil className="w-3 h-3" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-destructive hover:text-destructive"
                      onClick={() => handleDelete(b)}
                      aria-label="Delete block"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit schedule block" : "Add schedule block"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ms-start">Start time</Label>
                <Input
                  id="ms-start"
                  type="time"
                  value={form.start_time}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, start_time: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-end">End time</Label>
                <Input
                  id="ms-end"
                  type="time"
                  value={form.end_time}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, end_time: e.target.value }))
                  }
                />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Must stay within session time {trimToHHMM(sessionStart)}–
              {trimToHHMM(sessionEnd)}.
            </p>

            <div className="space-y-1.5">
              <Label htmlFor="ms-title">Activity title</Label>
              <Input
                id="ms-title"
                placeholder="e.g. Practice problems"
                value={form.title}
                maxLength={120}
                onChange={(e) =>
                  setForm((f) => ({ ...f, title: e.target.value }))
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ms-desc">Description</Label>
              <Textarea
                id="ms-desc"
                placeholder="Optional notes about this block"
                value={form.description}
                maxLength={500}
                rows={3}
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={create.isPending || update.isPending}
              >
                {(create.isPending || update.isPending) && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                {editing ? "Save changes" : "Add block"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ManualScheduler;
