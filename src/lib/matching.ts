// Real-time match scoring for study groups & events.
// Priority order:
//   1. BLUE  — current user is the host/creator
//   2. RED   — time is outside user's preferred availability
//   3. RED   — location is in a different city / clearly too far
//   4. GREEN — time fits + location matches/close to preferred
//   5. YELLOW — time fits but location is possible (same campus area)

import type { ScheduleItem } from "@/hooks/useScheduleConflicts";
import type { AvailabilityBlock } from "@/hooks/useAvailability";

export type MatchColor = "blue" | "green" | "yellow" | "red";

export interface MatchResult {
  color: MatchColor;
  label: string;
  explanation: string;
  conflict?: ScheduleItem | null;
}

export interface MatchableItem {
  date: string; // YYYY-MM-DD
  start_time: string; // HH:MM(:SS)
  end_time: string;
  location: string;
  /** Used to exclude self from conflict check. */
  id?: string;
  kind?: "study_group" | "event";
  /** Creator of this item — used for the BLUE host rule. */
  creator_id?: string;
}

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

const dayOfWeek = (ymd: string): number => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
};

const normalize = (s: string) => s.trim().toLowerCase();

/**
 * Simple, MVP location classifier.
 * - "close"    → matches a preferred location string (substring either way)
 * - "possible" → not preferred, but contains generic same-campus keywords
 * - "far"      → none of the above (treated as different city / too far)
 */
const SAME_AREA_KEYWORDS = [
  "campus",
  "library",
  "student union",
  "university",
  "college",
  "hall",
  "lab",
  "online",
  "zoom",
  "discord",
  "virtual",
];

export type LocationStatus = "close" | "possible" | "far";

export const checkLocationMatch = (
  itemLocation: string,
  preferredLocations: string[]
): LocationStatus => {
  const item = normalize(itemLocation);
  if (!item) return "possible"; // unknown location — don't punish to red

  const prefs = preferredLocations.map(normalize).filter(Boolean);
  for (const pref of prefs) {
    if (item.includes(pref) || pref.includes(item)) return "close";
  }

  if (SAME_AREA_KEYWORDS.some((k) => item.includes(k))) return "possible";
  return "far";
};

export const getMatch = (
  item: MatchableItem,
  schedule: ScheduleItem[],
  availability: AvailabilityBlock[],
  currentUserId?: string
): MatchResult => {
  // 1) BLUE — host always wins.
  if (currentUserId && item.creator_id && item.creator_id === currentUserId) {
    return {
      color: "blue",
      label: "You are the host",
      explanation: "You created this event or study group.",
    };
  }

  const itemStart = toMin(item.start_time);
  const itemEnd = toMin(item.end_time);

  // Hard schedule conflict — treat as RED outside-time too.
  for (const s of schedule) {
    if (s.date !== item.date) continue;
    if (item.id && s.id === item.id && s.kind === item.kind) continue;
    const es = toMin(s.start_time);
    const ee = toMin(s.end_time);
    if (itemStart < ee && itemEnd > es) {
      return {
        color: "red",
        label: "Outside your preferred time",
        explanation: `Overlaps with “${s.title}” (${s.role === "host" ? "you host" : "you joined"}) at this time.`,
        conflict: s,
      };
    }
  }

  // 2) RED — time outside preferred availability.
  const dow = dayOfWeek(item.date);
  const todays = availability.filter((a) => a.day_of_week === dow);

  const fitsAvailability =
    todays.length > 0 &&
    todays.some((a) => {
      const as = toMin(a.start_time);
      const ae = toMin(a.end_time);
      return itemStart >= as && itemEnd <= ae;
    });

  if (todays.length > 0 && !fitsAvailability) {
    return {
      color: "red",
      label: "Outside your preferred time",
      explanation: "This time is outside your saved availability for this day.",
    };
  }

  // Build the user's preferred locations set (from availability blocks).
  const preferredLocations = Array.from(
    new Set(
      availability
        .map((a) => a.preferred_location?.trim())
        .filter((s): s is string => !!s)
    )
  );

  const locationStatus = checkLocationMatch(item.location, preferredLocations);

  // 3) RED — location too far.
  if (locationStatus === "far" && preferredLocations.length > 0) {
    return {
      color: "red",
      label: "Location too far",
      explanation: "This location appears to be outside your preferred area.",
    };
  }

  // No availability set at all → soft yellow.
  if (todays.length === 0) {
    return {
      color: "yellow",
      label: "No availability set",
      explanation:
        "You're free of conflicts, but you haven't told us when or where you prefer to study on this day.",
    };
  }

  // 4) GREEN — time + location both good.
  if (locationStatus === "close") {
    return {
      color: "green",
      label: "Good match",
      explanation: "This fits your preferred time and location.",
    };
  }

  // 5) YELLOW — time fits, location is possible but not preferred.
  return {
    color: "yellow",
    label: "Location is possible",
    explanation: "The time works, but the location is not your preferred place.",
  };
};

// Tailwind class helpers — soft surfaces so text stays readable.
export const matchSurfaceClasses = (c: MatchColor): string => {
  switch (c) {
    case "blue":
      return "border-sky-400/60 bg-sky-50/60 dark:bg-sky-500/10";
    case "green":
      return "border-emerald-400/60 bg-emerald-50/60 dark:bg-emerald-500/10";
    case "yellow":
      return "border-amber-400/60 bg-amber-50/60 dark:bg-amber-500/10";
    case "red":
      return "border-rose-400/60 bg-rose-50/60 dark:bg-rose-500/10";
  }
};

export const matchPillClasses = (c: MatchColor): string => {
  switch (c) {
    case "blue":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300";
    case "green":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    case "yellow":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
    case "red":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300";
  }
};
