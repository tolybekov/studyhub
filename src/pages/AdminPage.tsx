import { useState } from "react";
import { Loader2, Shield, ShieldOff, Trash2, Square, XCircle, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import {
  useAdminStats,
  useAdminUsers,
  useAdminStudyGroups,
  useAdminEvents,
  useAdminReports,
  useAdminAction,
  useIsAdmin,
  useAnyAdminExists,
} from "@/hooks/useAdmin";
import { useAuth } from "@/contexts/AuthContext";

const statusBadge = (s: string) => {
  const cls =
    s === "active"
      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      : s === "completed"
      ? "bg-muted text-muted-foreground"
      : "bg-destructive/10 text-destructive";
  return <span className={`inline-flex px-2 py-0.5 rounded text-xs ${cls}`}>{s}</span>;
};

const Confirm = ({
  open,
  title,
  description,
  onCancel,
  onConfirm,
  destructive = true,
}: {
  open: boolean;
  title: string;
  description: string;
  onCancel: () => void;
  onConfirm: () => void;
  destructive?: boolean;
}) => (
  <AlertDialog open={open} onOpenChange={(o) => !o && onCancel()}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel onClick={onCancel}>Cancel</AlertDialogCancel>
        <AlertDialogAction
          onClick={onConfirm}
          className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
        >
          Confirm
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

const AdminPage = () => {
  const { user } = useAuth();
  const { data: isAdmin, isLoading: roleLoading } = useIsAdmin();
  const { data: anyAdmin, isLoading: anyLoading } = useAnyAdminExists();
  const action = useAdminAction();

  const [pending, setPending] = useState<{ title: string; desc: string; body: Record<string, unknown> } | null>(null);

  const run = (title: string, desc: string, body: Record<string, unknown>) =>
    setPending({ title, desc, body });

  const confirmRun = async () => {
    if (!pending) return;
    try {
      await action.mutateAsync(pending.body);
      toast({ title: "Done" });
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setPending(null);
    }
  };

  if (roleLoading || anyLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Bootstrap: if no admin exists yet, allow any signed-in user to claim it.
  if (!isAdmin && !anyAdmin) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <Shield className="w-10 h-10 mx-auto text-muted-foreground" />
        <h1 className="text-2xl font-semibold">Set up admin</h1>
        <p className="text-muted-foreground text-sm">
          No admin account exists yet. Promote your account to admin to access the dashboard.
        </p>
        <Button
          onClick={async () => {
            try {
              await action.mutateAsync({ action: "promote_self" });
              toast({ title: "You are now admin" });
            } catch (e) {
              toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
            }
          }}
          disabled={action.isPending}
        >
          {action.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Promote me to admin"}
        </Button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-3">
        <ShieldOff className="w-10 h-10 mx-auto text-destructive" />
        <h1 className="text-2xl font-semibold">Access denied</h1>
        <p className="text-muted-foreground text-sm">You must be an admin to view this page.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Shield className="w-5 h-5 text-primary" />
        <h1 className="text-2xl font-semibold tracking-tight">Admin Dashboard</h1>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="flex flex-wrap gap-1">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="groups">Study Groups</TabsTrigger>
          <TabsTrigger value="events">Events</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="danger" className="text-destructive">Danger Zone</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <OverviewSection />
        </TabsContent>
        <TabsContent value="users" className="mt-4">
          <UsersSection currentUserId={user?.id ?? ""} run={run} />
        </TabsContent>
        <TabsContent value="groups" className="mt-4">
          <GroupsSection run={run} />
        </TabsContent>
        <TabsContent value="events" className="mt-4">
          <EventsSection run={run} />
        </TabsContent>
        <TabsContent value="reports" className="mt-4">
          <ReportsSection />
        </TabsContent>
        <TabsContent value="danger" className="mt-4">
          <DangerZone run={run} />
        </TabsContent>
      </Tabs>

      <Confirm
        open={!!pending}
        title={pending?.title ?? ""}
        description={pending?.desc ?? "Are you sure? This cannot be undone."}
        onCancel={() => setPending(null)}
        onConfirm={confirmRun}
      />
    </div>
  );
};

const OverviewSection = () => {
  const { data, isLoading } = useAdminStats();
  if (isLoading) return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
  const items = [
    { label: "Total users", value: data?.users ?? 0 },
    { label: "Total study groups", value: data?.study_groups ?? 0 },
    { label: "Total events", value: data?.events ?? 0 },
    { label: "Active sessions", value: data?.active_sessions ?? 0 },
    { label: "Completed sessions", value: data?.completed_sessions ?? 0 },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      {items.map((i) => (
        <Card key={i.label} className="p-4">
          <div className="text-xs text-muted-foreground">{i.label}</div>
          <div className="text-2xl font-semibold mt-1">{i.value}</div>
        </Card>
      ))}
    </div>
  );
};

const UsersSection = ({
  currentUserId,
  run,
}: {
  currentUserId: string;
  run: (t: string, d: string, b: Record<string, unknown>) => void;
}) => {
  const { data, isLoading } = useAdminUsers();
  if (isLoading) return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
  return (
    <Card className="p-0 overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Username</TableHead>
            <TableHead>Full name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Created</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(data ?? []).map((u) => (
            <TableRow key={u.id}>
              <TableCell className="font-medium">{u.username}</TableCell>
              <TableCell>{u.full_name || "—"}</TableCell>
              <TableCell className="text-muted-foreground">{u.notification_email || "—"}</TableCell>
              <TableCell>
                <span
                  className={`inline-flex px-2 py-0.5 rounded text-xs ${
                    u.role === "admin"
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {u.role}
                </span>
              </TableCell>
              <TableCell className="text-muted-foreground text-xs">
                {new Date(u.created_at).toLocaleDateString()}
              </TableCell>
              <TableCell className="text-right space-x-2">
                {u.id !== currentUserId && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        run(
                          u.role === "admin" ? "Demote to student?" : "Promote to admin?",
                          u.role === "admin"
                            ? "This user will lose admin access."
                            : "This user will gain full admin access.",
                          { action: "set_role", user_id: u.id, role: u.role === "admin" ? "student" : "admin" }
                        )
                      }
                    >
                      {u.role === "admin" ? "Demote" : "Promote"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        run("Delete user?", `Permanently delete @${u.username}. This cannot be undone.`, {
                          action: "delete_user",
                          user_id: u.id,
                        })
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </>
                )}
                {u.id === currentUserId && (
                  <span className="text-xs text-muted-foreground">(you)</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
};

const GroupsSection = ({ run }: { run: (t: string, d: string, b: Record<string, unknown>) => void }) => {
  const { data, isLoading } = useAdminStudyGroups();
  if (isLoading) return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
  return (
    <Card className="p-0 overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Subject</TableHead>
            <TableHead>Topic</TableHead>
            <TableHead>Host</TableHead>
            <TableHead>When</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(data ?? []).map((g) => (
            <TableRow key={g.id}>
              <TableCell className="font-medium">{g.subject}</TableCell>
              <TableCell className="text-muted-foreground">{g.topic || "—"}</TableCell>
              <TableCell>{g.host?.username ?? "—"}</TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {g.date} · {g.start_time?.slice(0, 5)}–{g.end_time?.slice(0, 5)}
              </TableCell>
              <TableCell>{statusBadge(g.status)}</TableCell>
              <TableCell className="text-right space-x-2">
                {g.status === "active" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        run("Force end session?", "Marks this study group as completed immediately.", {
                          action: "force_end_study_group",
                          id: g.id,
                        })
                      }
                    >
                      <Square className="w-3.5 h-3.5 mr-1" /> End
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        run("Force cancel session?", "Marks this study group as cancelled.", {
                          action: "force_cancel_study_group",
                          id: g.id,
                        })
                      }
                    >
                      <XCircle className="w-3.5 h-3.5 mr-1" /> Cancel
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    run("Delete study group?", "This will remove the group and all its participants/ratings.", {
                      action: "delete_study_group",
                      id: g.id,
                    })
                  }
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
};

const EventsSection = ({ run }: { run: (t: string, d: string, b: Record<string, unknown>) => void }) => {
  const { data, isLoading } = useAdminEvents();
  if (isLoading) return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
  return (
    <Card className="p-0 overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Host</TableHead>
            <TableHead>When</TableHead>
            <TableHead>Location</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(data ?? []).map((e) => (
            <TableRow key={e.id}>
              <TableCell className="font-medium">{e.title}</TableCell>
              <TableCell>{e.host?.username ?? "—"}</TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {e.date} · {e.start_time?.slice(0, 5)}–{e.end_time?.slice(0, 5)}
              </TableCell>
              <TableCell className="text-muted-foreground">{e.location || "—"}</TableCell>
              <TableCell>{statusBadge(e.status)}</TableCell>
              <TableCell className="text-right">
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    run("Delete event?", "This will permanently remove the event.", {
                      action: "delete_event",
                      id: e.id,
                    })
                  }
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
};

const ReportsSection = () => {
  const { data, isLoading } = useAdminReports();
  if (isLoading) return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
  return (
    <div className="grid md:grid-cols-3 gap-4">
      <Card className="p-4">
        <h3 className="font-medium mb-3">Participants per group</h3>
        <ul className="space-y-1.5 text-sm">
          {data?.participantsPerGroup.length === 0 && <li className="text-muted-foreground">No data</li>}
          {data?.participantsPerGroup.map((r, i) => (
            <li key={i} className="flex justify-between">
              <span className="truncate">{r.group?.subject} — {r.group?.topic}</span>
              <span className="text-muted-foreground">{r.count}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="p-4">
        <h3 className="font-medium mb-3">Most active users</h3>
        <ul className="space-y-1.5 text-sm">
          {data?.mostActiveUsers.length === 0 && <li className="text-muted-foreground">No data</li>}
          {data?.mostActiveUsers.map((r, i) => (
            <li key={i} className="flex justify-between">
              <span>@{r.user?.username}</span>
              <span className="text-muted-foreground">{r.count} groups</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="p-4">
        <h3 className="font-medium mb-3">Average ratings</h3>
        <ul className="space-y-1.5 text-sm">
          {data?.averageRatings.length === 0 && <li className="text-muted-foreground">No ratings yet</li>}
          {data?.averageRatings.map((r, i) => (
            <li key={i} className="flex justify-between">
              <span>@{r.user?.username}</span>
              <span className="text-muted-foreground">
                {r.avg.toFixed(1)} ★ ({r.count})
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
};

const DangerZone = ({ run }: { run: (t: string, d: string, b: Record<string, unknown>) => void }) => {
  const items: Array<{ label: string; desc: string; body: Record<string, unknown> }> = [
    { label: "Clear all study groups", desc: "Delete every study group, participant, waitlist entry, and rating.", body: { action: "clear_study_groups" } },
    { label: "Clear all events", desc: "Delete every event and its participants.", body: { action: "clear_events" } },
    { label: "Clear all waitlists", desc: "Remove every waitlist entry across all study groups.", body: { action: "clear_waitlists" } },
    { label: "Clear all ratings", desc: "Delete every after-event rating.", body: { action: "clear_ratings" } },
    { label: "Reset demo data", desc: "Wipe all study groups, events, participants, waitlists, ratings, and AI schedules. Users are kept.", body: { action: "reset_demo_data" } },
    { label: "Delete all users (except you)", desc: "Permanently deletes every user account except your own. This cannot be undone.", body: { action: "delete_all_users" } },
  ];
  return (
    <Card className="p-5 border-destructive/40">
      <div className="flex items-center gap-2 mb-1">
        <AlertTriangle className="w-4 h-4 text-destructive" />
        <h3 className="font-medium text-destructive">Danger zone</h3>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        These actions are destructive and cannot be undone. Use only for demo / testing.
      </p>
      <div className="space-y-2">
        {items.map((i) => (
          <div
            key={i.label}
            className="flex items-center justify-between gap-4 p-3 rounded-md border border-border"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium">{i.label}</div>
              <div className="text-xs text-muted-foreground">{i.desc}</div>
            </div>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => run(`${i.label}?`, `${i.desc} Are you sure? This cannot be undone.`, i.body)}
            >
              Run
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
};

export default AdminPage;
