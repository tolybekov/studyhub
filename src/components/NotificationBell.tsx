import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, BellRing, Check, CheckCheck, Trash2 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  useNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  type AppNotification,
  type NotificationType,
} from "@/hooks/useNotifications";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

const formatRelative = (iso: string) => {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
};

const typeAccent: Record<NotificationType, string> = {
  waitlist: "bg-amber-500",
  rating: "bg-emerald-500",
  upcoming: "bg-blue-500",
  system: "bg-muted-foreground",
};

const NotificationBell = () => {
  const [open, setOpen] = useState(false);
  const { data = [], unreadCount } = useNotifications();
  const markOne = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();

  const handleClick = async (n: AppNotification) => {
    if (!n.read) markOne.mutate(n.id);

    // If the notification references a study group, verify it still exists
    // and is not cancelled before navigating.
    if (n.related_group_id) {
      const { data: g, error } = await supabase
        .from("study_groups")
        .select("id, status")
        .eq("id", n.related_group_id)
        .maybeSingle();

      if (error || !g) {
        toast.error("Session no longer available");
        return;
      }
      if (g.status === "cancelled") {
        toast.error("Session no longer available", {
          description: "This study session was cancelled.",
        });
        return;
      }

      navigate(`/groups?group=${g.id}`);
      setOpen(false);
      return;
    }

    if (n.action_link) {
      navigate(n.action_link);
      setOpen(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await supabase.from("notifications").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["notifications", user?.id] });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="relative text-muted-foreground hover:text-foreground"
          aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        >
          {unreadCount > 0 ? (
            <BellRing className="w-4 h-4" />
          ) : (
            <Bell className="w-4 h-4" />
          )}
          {unreadCount > 0 && (
            <span
              className={cn(
                "absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1",
                "rounded-full bg-primary text-primary-foreground",
                "text-[10px] font-semibold flex items-center justify-center"
              )}
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[360px] p-0 overflow-hidden"
      >
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-border">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold">Notifications</span>
            {unreadCount > 0 && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                {unreadCount} new
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => markAll.mutate()}
              disabled={markAll.isPending}
            >
              <CheckCheck className="w-3 h-3 mr-1" />
              Mark all read
            </Button>
          )}
        </div>

        <ScrollArea className="max-h-[400px]">
          {data.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <Bell className="w-8 h-8 mx-auto text-muted-foreground/50 mb-2" />
              <p className="text-sm font-medium text-foreground">All caught up</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                You'll see waitlist updates, ratings, and session reminders here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {data.map((n) => (
                <li
                  key={n.id}
                  className={cn(
                    "group relative px-3 py-2.5 cursor-pointer transition-colors",
                    "hover:bg-secondary/60",
                    !n.read && "bg-primary/5"
                  )}
                  onClick={() => handleClick(n)}
                >
                  <div className="flex gap-2.5">
                    <div className="pt-1 shrink-0">
                      <span
                        className={cn(
                          "block w-2 h-2 rounded-full",
                          typeAccent[n.type]
                        )}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={cn(
                            "text-[13px] leading-snug",
                            !n.read ? "font-semibold" : "font-medium"
                          )}
                        >
                          {n.title}
                        </p>
                        <span className="text-[10px] text-muted-foreground shrink-0 mt-0.5">
                          {formatRelative(n.created_at)}
                        </span>
                      </div>
                      <p className="text-[12px] text-muted-foreground mt-0.5 leading-snug">
                        {n.message}
                      </p>
                      {n.action_label && n.action_link && (
                        <div className="mt-1.5">
                          <span className="text-[11px] font-medium text-primary hover:underline">
                            {n.action_label} →
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity flex flex-col gap-0.5 shrink-0">
                      {!n.read && (
                        <button
                          aria-label="Mark as read"
                          onClick={(e) => {
                            e.stopPropagation();
                            markOne.mutate(n.id);
                          }}
                          className="p-1 rounded hover:bg-background text-muted-foreground hover:text-foreground"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        aria-label="Dismiss"
                        onClick={(e) => handleDelete(n.id, e)}
                        className="p-1 rounded hover:bg-background text-muted-foreground hover:text-destructive-foreground"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
};

export default NotificationBell;
