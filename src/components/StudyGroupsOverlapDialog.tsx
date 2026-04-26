import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import StudyGroupCard from "./StudyGroupCard";
import { type StudyGroupWithMeta } from "@/hooks/useStudyGroups";
import { formatTimeSlot } from "@/lib/dateUtils";

interface Props {
  open: boolean;
  onClose: () => void;
  groups: StudyGroupWithMeta[];
  onSelect: (g: StudyGroupWithMeta) => void;
}

const StudyGroupsOverlapDialog = ({ open, onClose, groups, onSelect }: Props) => {
  const sorted = [...groups].sort((a, b) =>
    a.start_time.localeCompare(b.start_time)
  );
  const minStart = sorted[0]?.start_time;
  const maxEnd = sorted.reduce(
    (acc, g) => (g.end_time > acc ? g.end_time : acc),
    sorted[0]?.end_time ?? ""
  );

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {groups.length} study groups
            {minStart && (
              <span className="block text-sm font-normal text-muted-foreground mt-1">
                {formatTimeSlot(minStart)} – {formatTimeSlot(maxEnd)}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {sorted.map((g) => (
            <div key={g.id} className="min-h-[160px]">
              <StudyGroupCard
                group={g}
                onClick={(grp) => {
                  onClose();
                  onSelect(grp);
                }}
              />
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default StudyGroupsOverlapDialog;
