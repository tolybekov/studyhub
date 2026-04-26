// Demo-safe waitlist email simulator.
// No external email provider is used — this records "sent" emails locally
// so the demo flow looks reliable and the host can preview what would be sent.

import { supabase } from "@/integrations/supabase/client";
import { formatTimeSlot, ymdToLabelParts, todayYMD } from "@/lib/dateUtils";

export interface DemoEmailRecord {
  id: string;
  group_id: string;
  recipient: string;
  recipient_name: string;
  subject: string;
  body: string;
  status: "Demo Sent";
  sent_at: string; // ISO timestamp
}

const STORAGE_KEY = "studyhub_demo_waitlist_emails";
const MAX_RECORDS = 50;

const isBrowser = () => typeof window !== "undefined";

const readStore = (): DemoEmailRecord[] => {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DemoEmailRecord[]) : [];
  } catch {
    return [];
  }
};

const writeStore = (records: DemoEmailRecord[]) => {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(records.slice(0, MAX_RECORDS))
    );
    // Notify same-tab listeners (storage event only fires across tabs).
    window.dispatchEvent(new CustomEvent("demo-email-updated"));
  } catch {
    /* ignore */
  }
};

const buildBody = (opts: {
  greetingName: string;
  subjectLine: string;
  topic: string;
  date: string;
  start_time: string;
  end_time: string;
  location: string;
}) => {
  const { primary, secondary } = ymdToLabelParts(opts.date, todayYMD());
  const time = `${formatTimeSlot(opts.start_time)} – ${formatTimeSlot(opts.end_time)}`;
  return (
    `Hi ${opts.greetingName},\n\n` +
    `Good news — a spot just opened up in a study group you joined the waitlist for:\n\n` +
    `Subject: ${opts.subjectLine}${opts.topic ? ` — ${opts.topic}` : ""}\n` +
    `Date: ${primary} (${secondary})\n` +
    `Time: ${time}\n` +
    `Location: ${opts.location || "TBD"}\n\n` +
    `Open StudyHub to claim your seat before it fills up again.\n\n` +
    `— The StudyHub Team`
  );
};

/**
 * Simulate sending waitlist emails to the next users in line.
 * Returns the records that were "sent" so the caller can show feedback.
 */
export const sendDemoWaitlistEmails = async (
  groupId: string
): Promise<DemoEmailRecord[]> => {
  // Load group
  const { data: group, error: gErr } = await supabase
    .from("study_groups")
    .select(
      "id, subject, topic, date, start_time, end_time, location, max_participants, status"
    )
    .eq("id", groupId)
    .maybeSingle();
  if (gErr || !group) return [];
  if (group.status && group.status !== "active") return [];

  // Capacity check
  const { count: partCount } = await supabase
    .from("study_group_participants")
    .select("user_id", { count: "exact", head: true })
    .eq("group_id", groupId);
  const openSeats = group.max_participants - (partCount ?? 0);
  if (openSeats <= 0) return [];

  // Next un-notified entries (FIFO)
  const { data: waitlist } = await supabase
    .from("study_group_waitlist")
    .select("id, user_id, created_at")
    .eq("group_id", groupId)
    .is("notified_at", null)
    .order("created_at", { ascending: true })
    .limit(openSeats);
  if (!waitlist || waitlist.length === 0) return [];

  const userIds = waitlist.map((w) => w.user_id);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, username, notification_email")
    .in("id", userIds);
  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  const subjectLine = group.subject || "Study Group";
  const subject = `A spot just opened in "${subjectLine}"`;

  const sent: DemoEmailRecord[] = [];
  const now = new Date().toISOString();

  for (const entry of waitlist) {
    const profile = profileMap.get(entry.user_id);
    const recipient =
      profile?.notification_email?.trim() || `${profile?.username ?? "user"}@demo.local`;
    const greetingName =
      profile?.full_name?.trim() || profile?.username || "there";

    const body = buildBody({
      greetingName,
      subjectLine,
      topic: group.topic ?? "",
      date: group.date,
      start_time: group.start_time,
      end_time: group.end_time,
      location: group.location,
    });

    const record: DemoEmailRecord = {
      id: `demo_${entry.id}_${Date.now()}`,
      group_id: groupId,
      recipient,
      recipient_name: greetingName,
      subject,
      body,
      status: "Demo Sent",
      sent_at: now,
    };

    // Console log for testing
    console.log("DEMO EMAIL SENT", {
      recipient: record.recipient,
      subject: record.subject,
      timestamp: record.sent_at,
    });

    sent.push(record);

    // Mark as notified so the queue logic stays consistent.
    await supabase
      .from("study_group_waitlist")
      .update({ notified_at: now })
      .eq("id", entry.id);

    // Persist an in-app notification for the promoted user.
    await supabase.from("notifications").insert({
      user_id: entry.user_id,
      type: "waitlist",
      title: "A spot opened in your study session",
      message: `You've been moved off the waitlist for ${subjectLine}${
        group.topic ? ` — ${group.topic}` : ""
      }. Open the group to claim your seat.`,
      action_label: "View Session",
      action_link: `/groups?group=${groupId}`,
      related_group_id: groupId,
    });
  }

  if (sent.length > 0) {
    const existing = readStore();
    writeStore([...sent, ...existing]);
  }
  return sent;
};

export const getDemoEmailsForGroup = (groupId: string): DemoEmailRecord[] =>
  readStore().filter((r) => r.group_id === groupId);

export const subscribeDemoEmails = (cb: () => void) => {
  if (!isBrowser()) return () => {};
  const handler = () => cb();
  window.addEventListener("demo-email-updated", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("demo-email-updated", handler);
    window.removeEventListener("storage", handler);
  };
};
