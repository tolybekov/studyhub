import { useEffect, useState } from "react";
import { Mail, CheckCircle2, Clock } from "lucide-react";
import {
  getDemoEmailsForGroup,
  subscribeDemoEmails,
  type DemoEmailRecord,
} from "@/lib/demoEmail";

interface Props {
  groupId: string;
}

const formatTimestamp = (iso: string) => {
  try {
    const d = new Date(iso);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
};

const WaitlistEmailPreview = ({ groupId }: Props) => {
  const [records, setRecords] = useState<DemoEmailRecord[]>(() =>
    getDemoEmailsForGroup(groupId)
  );

  useEffect(() => {
    setRecords(getDemoEmailsForGroup(groupId));
    return subscribeDemoEmails(() =>
      setRecords(getDemoEmailsForGroup(groupId))
    );
  }, [groupId]);

  if (records.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border p-3">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1">
          <Mail className="w-3.5 h-3.5" />
          Waitlist Email Preview
        </div>
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          When a spot opens, the next student on the waitlist will be notified
          here. No emails sent yet for this group.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-border bg-secondary/30 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border bg-background/60">
        <div className="flex items-center gap-2 text-xs font-medium">
          <Mail className="w-3.5 h-3.5 text-primary" />
          Waitlist Email Preview
        </div>
        <span className="text-[10px] text-muted-foreground">
          {records.length} sent
        </span>
      </div>

      <div className="divide-y divide-border max-h-64 overflow-y-auto">
        {records.map((r) => (
          <div key={r.id} className="p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                <CheckCircle2 className="w-3 h-3" />
                {r.status}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                <Clock className="w-3 h-3" />
                {formatTimestamp(r.sent_at)}
              </span>
            </div>

            <div className="space-y-1 text-[11px]">
              <div className="flex gap-1.5">
                <span className="text-muted-foreground w-14 shrink-0">To:</span>
                <span className="font-medium truncate">{r.recipient}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="text-muted-foreground w-14 shrink-0">
                  Subject:
                </span>
                <span className="font-medium">{r.subject}</span>
              </div>
            </div>

            <pre className="text-[11px] leading-relaxed whitespace-pre-wrap font-sans bg-background/60 rounded p-2 border border-border text-foreground/80">
              {r.body}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
};

export default WaitlistEmailPreview;
