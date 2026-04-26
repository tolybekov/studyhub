import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Loader2, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  TIME_SLOTS,
  todayYMD,
  addDaysYMD,
  ymdToLabelParts,
  formatTimeSlot,
  slotKey,
  timeToMinutes,
  SCHEDULE_START_MIN,
  SCHEDULE_END_MIN,
  SLOT_HEIGHT_PX,
} from "@/lib/dateUtils";
import { useStudyGroups, type StudyGroupWithMeta } from "@/hooks/useStudyGroups";
import StudyGroupDialog from "@/components/StudyGroupDialog";
import StudyGroupCard from "@/components/StudyGroupCard";
import StudyGroupsOverlapDialog from "@/components/StudyGroupsOverlapDialog";
import StudyGroupDetailDialog from "@/components/StudyGroupDetailDialog";

interface Cluster {
  id: string;
  groups: StudyGroupWithMeta[];
  startMin: number;
  endMin: number;
  topPx: number;
  heightPx: number;
}

const clusterDay = (groups: StudyGroupWithMeta[]): Cluster[] => {
  const sorted = [...groups].sort(
    (a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time)
  );

  const clusters: Cluster[] = [];
  for (const g of sorted) {
    const startMin = timeToMinutes(g.start_time);
    const endMin = timeToMinutes(g.end_time);
    const last = clusters[clusters.length - 1];
    if (last && startMin < last.endMin) {
      last.groups.push(g);
      last.endMin = Math.max(last.endMin, endMin);
    } else {
      clusters.push({
        id: g.id,
        groups: [g],
        startMin,
        endMin,
      } as Cluster);
    }
  }

  return clusters.map((c) => {
    const clampedStart = Math.max(SCHEDULE_START_MIN, c.startMin);
    const clampedEnd = Math.min(SCHEDULE_END_MIN, c.endMin);
    const pxPerMin = SLOT_HEIGHT_PX / 60;
    return {
      ...c,
      topPx: (clampedStart - SCHEDULE_START_MIN) * pxPerMin,
      heightPx: Math.max(40, (clampedEnd - clampedStart) * pxPerMin),
    };
  });
};

const StudyGroupsPage = () => {
  const today = todayYMD();
  const [offset, setOffset] = useState(0);

  const days = useMemo(
    () => [0, 1, 2, 3].map((i) => addDaysYMD(today, offset * 4 + i)),
    [today, offset]
  );
  const startDate = days[0];
  const endDate = days[3];

  const { data: allGroups = [], isLoading } = useStudyGroups(startDate, endDate);

  // Hide past sessions from the calendar — they live in Profile → History.
  const groups = useMemo(() => {
    const now = new Date();
    return allGroups.filter((g) => {
      if (g.status === "completed") return false;
      if (g.date < today) return false;
      if (g.date > today) return true;
      const [h, m] = g.end_time.split(":").map(Number);
      return now.getHours() * 60 + now.getMinutes() < h * 60 + (m || 0);
    });
  }, [allGroups, today]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogDate, setDialogDate] = useState(today);
  const [dialogTime, setDialogTime] = useState<string | undefined>(undefined);
  const [editing, setEditing] = useState<StudyGroupWithMeta | null>(null);

  const [overlapGroups, setOverlapGroups] = useState<StudyGroupWithMeta[] | null>(
    null
  );
  const [detailGroup, setDetailGroup] = useState<StudyGroupWithMeta | null>(null);

  const openCreate = (date: string) => {
    setEditing(null);
    setDialogDate(date);
    setDialogTime(undefined);
    setDialogOpen(true);
  };

  const openEdit = (g: StudyGroupWithMeta) => {
    setEditing(g);
    setDialogDate(g.date);
    setDialogTime(slotKey(g.start_time));
    setDialogOpen(true);
  };

  const clustersByDay = useMemo(() => {
    const map = new Map<string, Cluster[]>();
    for (const d of days) {
      const dayGroups = groups.filter((g) => g.date === d);
      map.set(d, clusterDay(dayGroups));
    }
    return map;
  }, [groups, days]);

  const totalHeight = ((SCHEDULE_END_MIN - SCHEDULE_START_MIN) / 60) * SLOT_HEIGHT_PX;

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Study Groups</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Find or host study sessions with classmates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {offset > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setOffset((o) => Math.max(0, o - 1))}
              aria-label="Previous days"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOffset((o) => o + 1)}
            aria-label="Next days"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
          <Button size="sm" onClick={() => openCreate(today)}>
            <Plus className="w-4 h-4 mr-1" /> Add
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
          {/* Day headers */}
          <div className="grid grid-cols-[80px_repeat(4,1fr)] border-b border-border bg-secondary/40">
            <div className="p-3 text-xs font-medium text-muted-foreground">Time</div>
            {days.map((d) => {
              const { primary, secondary, isToday } = ymdToLabelParts(d, today);
              return (
                <button
                  key={d}
                  onClick={() => openCreate(d)}
                  className={`p-3 text-center border-l border-border hover:bg-secondary/70 transition-colors group ${
                    isToday ? "bg-primary/5" : ""
                  }`}
                  aria-label={`Add study group on ${primary}`}
                >
                  <p
                    className={`text-sm font-semibold ${
                      isToday ? "text-primary" : "text-foreground"
                    }`}
                  >
                    {primary}
                  </p>
                  <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                    {secondary}
                    <Plus className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                </button>
              );
            })}
          </div>

          {/* Schedule body */}
          <div className="grid grid-cols-[80px_repeat(4,1fr)]">
            {/* Time gutter */}
            <div className="border-r border-border bg-secondary/20">
              {TIME_SLOTS.map((t) => (
                <div
                  key={t}
                  className="px-3 text-xs font-medium text-muted-foreground border-b border-border last:border-b-0 flex items-start pt-1"
                  style={{ height: `${SLOT_HEIGHT_PX}px` }}
                >
                  {formatTimeSlot(t)}
                </div>
              ))}
            </div>

            {/* Day columns */}
            {days.map((d) => {
              const clusters = clustersByDay.get(d) ?? [];
              return (
                <div
                  key={d}
                  className="relative border-l border-border"
                  style={{ height: `${totalHeight}px` }}
                >
                  {/* Hour grid lines (view-only) */}
                  {TIME_SLOTS.map((t) => (
                    <div
                      key={t}
                      className="absolute left-0 right-0 border-b border-border last:border-b-0 pointer-events-none"
                      style={{
                        top: `${((timeToMinutes(t) - SCHEDULE_START_MIN) / 60) * SLOT_HEIGHT_PX}px`,
                        height: `${SLOT_HEIGHT_PX}px`,
                      }}
                    />
                  ))}

                  {/* Clusters */}
                  {clusters.map((c) => (
                    <div
                      key={c.id}
                      className="absolute left-0 right-0 p-1"
                      style={{
                        top: `${c.topPx}px`,
                        height: `${c.heightPx}px`,
                      }}
                    >
                      {c.groups.length === 1 ? (
                        <StudyGroupCard
                          group={c.groups[0]}
                          onClick={setDetailGroup}
                        />
                      ) : (
                        <button
                          onClick={() => setOverlapGroups(c.groups)}
                          className="w-full h-full bg-primary/10 hover:bg-primary/15 border-2 border-primary/40 border-dashed rounded-xl p-3 flex flex-col items-center justify-center gap-1 transition-colors text-primary"
                        >
                          <Layers className="w-5 h-5" />
                          <span className="text-sm font-semibold">
                            {c.groups.length} study groups
                          </span>
                          <span className="text-[11px] opacity-80">
                            {formatTimeSlot(c.groups[0].start_time)} – tap to view all
                          </span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <StudyGroupDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        defaultDate={dialogDate}
        defaultTime={dialogTime}
        editing={editing}
      />

      <StudyGroupsOverlapDialog
        open={!!overlapGroups}
        onClose={() => setOverlapGroups(null)}
        groups={overlapGroups ?? []}
        onSelect={setDetailGroup}
      />

      <StudyGroupDetailDialog
        group={detailGroup}
        open={!!detailGroup}
        onClose={() => setDetailGroup(null)}
        onEdit={openEdit}
      />
    </div>
  );
};

export default StudyGroupsPage;
