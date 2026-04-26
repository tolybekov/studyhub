import { MapPin, Users, Crown, Clock, Sparkles, BellRing, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { type StudyGroupWithMeta } from "@/hooks/useStudyGroups";
import { formatTimeSlot } from "@/lib/dateUtils";
import { useMatchScore } from "@/hooks/useMatchScore";
import { matchPillClasses, matchSurfaceClasses } from "@/lib/matching";
import { useWaitlistForGroup } from "@/hooks/useWaitlist";

interface Props {
  group: StudyGroupWithMeta;
  onClick: (g: StudyGroupWithMeta) => void;
}

const StudyGroupCard = ({ group, onClick }: Props) => {
  const { user } = useAuth();
  const isHost = user?.id === group.creator_id;
  const isFull = group.participant_count >= group.max_participants;
  const { data: waitlist } = useWaitlistForGroup(isFull ? group.id : undefined);
  const { score } = useMatchScore();
  const match = score({
    id: group.id,
    kind: "study_group",
    date: group.date,
    start_time: group.start_time,
    end_time: group.end_time,
    location: group.location,
    creator_id: group.creator_id,
  });

  return (
    <button
      onClick={() => onClick(group)}
      className={`text-left bg-card border-2 rounded-xl p-3 shadow-sm hover:shadow-md transition-all h-full w-full flex flex-col overflow-hidden ${matchSurfaceClasses(match.color)}`}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-primary truncate">{group.subject}</p>
          <p className="text-sm font-medium text-foreground truncate">{group.topic}</p>
        </div>
        {isHost && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary">
            <Crown className="w-3 h-3" /> Host
          </span>
        )}
      </div>

      <p className="text-xs text-muted-foreground truncate">
        {isHost ? "You" : group.creator_name}
      </p>

      <div className="flex items-center gap-1 mt-1 text-[11px] text-muted-foreground">
        <Clock className="w-3 h-3 shrink-0" />
        <span className="truncate">
          {formatTimeSlot(group.start_time)} – {formatTimeSlot(group.end_time)}
        </span>
      </div>

      <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1 truncate min-w-0">
          <MapPin className="w-3 h-3 shrink-0" />
          <span className="truncate">{group.location || "TBD"}</span>
        </span>
        <span className="inline-flex items-center gap-1 ml-auto shrink-0">
          <Users className="w-3 h-3" />
          {group.participant_count}/{group.max_participants}
        </span>
      </div>

      <span
        className={`mt-2 inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded self-start ${matchPillClasses(match.color)}`}
      >
        <Sparkles className="w-3 h-3" /> {match.label}
      </span>

      {group.user_has_joined && !isHost && (
        <span className="mt-1 inline-flex items-center justify-center text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary self-start">
          Joined
        </span>
      )}

      {group.status === "completed" && (
        <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 self-start">
          <CheckCircle2 className="w-3 h-3" /> Completed
        </span>
      )}

      {isFull && !isHost && !group.user_has_joined && group.status !== "completed" && (
        <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 self-start">
          <BellRing className="w-3 h-3" />
          {waitlist?.userOnWaitlist
            ? `On waitlist${waitlist.userPosition ? ` · #${waitlist.userPosition}` : ""}`
            : `Full${(waitlist?.count ?? 0) > 0 ? ` · ${waitlist!.count} waiting` : ""}`}
        </span>
      )}
    </button>
  );
};

export default StudyGroupCard;
