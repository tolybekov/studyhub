// Pure date utilities — no time-zone surprises.

export const TIME_SLOTS = [
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
];

export const formatYMD = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export const todayYMD = (): string => formatYMD(new Date());

export const addDaysYMD = (ymd: string, days: number): string => {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatYMD(dt);
};

export const ymdToLabelParts = (ymd: string, todayStr: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString(undefined, { weekday: "short" });
  const monthDay = dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });

  const tomorrow = addDaysYMD(todayStr, 1);
  let label = weekday;
  if (ymd === todayStr) label = "Today";
  else if (ymd === tomorrow) label = "Tomorrow";

  return { primary: label, secondary: monthDay, isToday: ymd === todayStr };
};

// Convert "HH:MM" or "HH:MM:SS" → "9:00 AM"
export const formatTimeSlot = (time: string): string => {
  const [hStr, mStr] = time.split(":");
  const h = Number(hStr);
  const m = mStr ?? "00";
  const period = h >= 12 ? "PM" : "AM";
  const display = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${display}:${m} ${period}`;
};

// Normalize "HH:MM:SS" or "HH:MM" → "HH:MM" for comparing to TIME_SLOTS.
export const slotKey = (time: string): string => time.slice(0, 5);

// Convert "HH:MM" or "HH:MM:SS" → minutes since midnight.
export const timeToMinutes = (time: string): number => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + (m || 0);
};

// How many TIME_SLOTS (1-hour slots) does this duration span? Min 1.
export const slotsForRange = (start: string, end: string): number => {
  const mins = timeToMinutes(end) - timeToMinutes(start);
  return Math.max(1, Math.ceil(mins / 60));
};

// Schedule constants — keep in sync with StudyGroupsPage layout.
export const SCHEDULE_START_MIN = 9 * 60; // 9:00 AM
export const SCHEDULE_END_MIN = 18 * 60; // 6:00 PM (one slot past 5:00)
export const SLOT_HEIGHT_PX = 80; // height of one full hour

