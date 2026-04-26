import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export type AppRole = "admin" | "student";

export interface AdminUserRow {
  id: string;
  username: string;
  full_name: string;
  notification_email: string | null;
  created_at: string;
  role: AppRole;
}

/** Whether the current user has the admin role. */
export const useIsAdmin = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["is-admin", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return false;
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
};

/** Whether ANY admin exists (used to allow the first user to bootstrap themselves). */
export const useAnyAdminExists = () => {
  return useQuery({
    queryKey: ["any-admin-exists"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin")
        .limit(1);
      if (error) throw error;
      return (data?.length ?? 0) > 0;
    },
  });
};

export const useAdminStats = () => {
  return useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const [users, groups, events, activeGroups, completedGroups] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("study_groups").select("id", { count: "exact", head: true }),
        supabase.from("events").select("id", { count: "exact", head: true }),
        supabase.from("study_groups").select("id", { count: "exact", head: true }).eq("status", "active"),
        supabase.from("study_groups").select("id", { count: "exact", head: true }).eq("status", "completed"),
      ]);
      return {
        users: users.count ?? 0,
        study_groups: groups.count ?? 0,
        events: events.count ?? 0,
        active_sessions: activeGroups.count ?? 0,
        completed_sessions: completedGroups.count ?? 0,
      };
    },
  });
};

export const useAdminUsers = () => {
  return useQuery({
    queryKey: ["admin-users"],
    queryFn: async (): Promise<AdminUserRow[]> => {
      const { data: profiles, error } = await supabase
        .from("profiles")
        .select("id, username, full_name, notification_email, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const { data: roles } = await supabase.from("user_roles").select("user_id, role");
      const roleMap = new Map<string, AppRole>();
      (roles ?? []).forEach((r) => {
        // admin wins over student
        if (r.role === "admin" || !roleMap.has(r.user_id)) {
          roleMap.set(r.user_id, r.role as AppRole);
        }
      });
      return (profiles ?? []).map((p) => ({
        ...p,
        role: roleMap.get(p.id) ?? "student",
      }));
    },
  });
};

export const useAdminStudyGroups = () => {
  return useQuery({
    queryKey: ["admin-study-groups"],
    queryFn: async () => {
      const { data: groups, error } = await supabase
        .from("study_groups")
        .select("id, subject, topic, date, start_time, end_time, status, creator_id, max_participants")
        .order("date", { ascending: false });
      if (error) throw error;
      const creatorIds = Array.from(new Set((groups ?? []).map((g) => g.creator_id)));
      const { data: hosts } = creatorIds.length
        ? await supabase.from("profiles").select("id, username, full_name").in("id", creatorIds)
        : { data: [] as Array<{ id: string; username: string; full_name: string }> };
      const hostMap = new Map((hosts ?? []).map((h) => [h.id, h]));
      const { data: parts } = await supabase
        .from("study_group_participants")
        .select("group_id");
      const partCount = new Map<string, number>();
      (parts ?? []).forEach((p) => partCount.set(p.group_id, (partCount.get(p.group_id) ?? 0) + 1));
      return (groups ?? []).map((g) => ({
        ...g,
        host: hostMap.get(g.creator_id) ?? null,
        participant_count: partCount.get(g.id) ?? 0,
      }));
    },
  });
};

export const useAdminEvents = () => {
  return useQuery({
    queryKey: ["admin-events"],
    queryFn: async () => {
      const { data: events, error } = await supabase
        .from("events")
        .select("id, title, date, start_time, end_time, location, status, creator_id")
        .order("date", { ascending: false });
      if (error) throw error;
      const creatorIds = Array.from(new Set((events ?? []).map((e) => e.creator_id)));
      const { data: hosts } = creatorIds.length
        ? await supabase.from("profiles").select("id, username, full_name").in("id", creatorIds)
        : { data: [] as Array<{ id: string; username: string; full_name: string }> };
      const hostMap = new Map((hosts ?? []).map((h) => [h.id, h]));
      return (events ?? []).map((e) => ({ ...e, host: hostMap.get(e.creator_id) ?? null }));
    },
  });
};

export const useAdminReports = () => {
  return useQuery({
    queryKey: ["admin-reports"],
    queryFn: async () => {
      const [{ data: parts }, { data: ratings }, { data: profiles }, { data: groups }] = await Promise.all([
        supabase.from("study_group_participants").select("group_id, user_id"),
        supabase.from("study_group_ratings").select("rating, rated_user_id"),
        supabase.from("profiles").select("id, username, full_name"),
        supabase.from("study_groups").select("id, subject, topic"),
      ]);

      const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));
      const groupMap = new Map((groups ?? []).map((g) => [g.id, g]));

      // participants per group
      const perGroup = new Map<string, number>();
      (parts ?? []).forEach((p) => perGroup.set(p.group_id, (perGroup.get(p.group_id) ?? 0) + 1));
      const participantsPerGroup = Array.from(perGroup.entries())
        .map(([gid, count]) => ({ group: groupMap.get(gid), count }))
        .filter((r) => r.group)
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      // most active users
      const userActivity = new Map<string, number>();
      (parts ?? []).forEach((p) => userActivity.set(p.user_id, (userActivity.get(p.user_id) ?? 0) + 1));
      const mostActiveUsers = Array.from(userActivity.entries())
        .map(([uid, count]) => ({ user: profMap.get(uid), count }))
        .filter((r) => r.user)
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      // average rating per user
      const sums = new Map<string, { sum: number; n: number }>();
      (ratings ?? []).forEach((r) => {
        const cur = sums.get(r.rated_user_id) ?? { sum: 0, n: 0 };
        cur.sum += r.rating;
        cur.n += 1;
        sums.set(r.rated_user_id, cur);
      });
      const averageRatings = Array.from(sums.entries())
        .map(([uid, { sum, n }]) => ({ user: profMap.get(uid), avg: sum / n, count: n }))
        .filter((r) => r.user)
        .sort((a, b) => b.avg - a.avg);

      return { participantsPerGroup, mostActiveUsers, averageRatings };
    },
  });
};

const invokeAdmin = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("admin-actions", { body });
  if (error) throw error;
  if (data && typeof data === "object" && "error" in data && data.error) {
    throw new Error(String((data as { error: string }).error));
  }
  return data;
};

export const useAdminAction = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: invokeAdmin,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-study-groups"] });
      qc.invalidateQueries({ queryKey: ["admin-events"] });
      qc.invalidateQueries({ queryKey: ["admin-reports"] });
      qc.invalidateQueries({ queryKey: ["is-admin"] });
      qc.invalidateQueries({ queryKey: ["any-admin-exists"] });
    },
  });
};
