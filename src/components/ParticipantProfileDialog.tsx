import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, GraduationCap, BookOpen, Sparkles, MapPin, Clock } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAvailability, DAY_LABELS } from "@/hooks/useAvailability";
import { formatTimeSlot } from "@/lib/dateUtils";

interface Props {
  userId: string | null;
  open: boolean;
  onClose: () => void;
}

interface PublicProfile {
  id: string;
  full_name: string;
  username: string;
  major: string;
  class_level: string;
  preferred_study_times: string;
  preferred_study_style: string;
  location_preference: string;
  bio: string;
}

const ParticipantProfileDialog = ({ userId, open, onClose }: Props) => {
  const { data: profile, isLoading } = useQuery({
    queryKey: ["public_profile", userId],
    enabled: !!userId && open,
    queryFn: async (): Promise<PublicProfile | null> => {
      if (!userId) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, full_name, username, major, class_level, preferred_study_times, preferred_study_style, location_preference, bio"
        )
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return data as PublicProfile | null;
    },
  });

  const { data: availability = [] } = useAvailability(userId ?? undefined);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Student profile</DialogTitle>
        </DialogHeader>

        {isLoading || !profile ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-lg font-semibold">
                {(profile.full_name || profile.username).slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h3 className="font-semibold truncate">{profile.full_name || profile.username}</h3>
                <p className="text-xs text-muted-foreground truncate">@{profile.username}</p>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              {profile.major && (
                <p className="flex items-start gap-2">
                  <GraduationCap className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                  <span><span className="text-muted-foreground">Major:</span> {profile.major}</span>
                </p>
              )}
              {profile.class_level && (
                <p className="flex items-start gap-2">
                  <BookOpen className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                  <span><span className="text-muted-foreground">Year:</span> {profile.class_level}</span>
                </p>
              )}
              {profile.preferred_study_style && (
                <p className="flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                  <span><span className="text-muted-foreground">Study style:</span> {profile.preferred_study_style}</span>
                </p>
              )}
              {profile.location_preference && (
                <p className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                  <span><span className="text-muted-foreground">Prefers:</span> {profile.location_preference}</span>
                </p>
              )}
            </div>

            {profile.bio && (
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                  About
                </p>
                <p className="text-sm whitespace-pre-wrap">{profile.bio}</p>
              </div>
            )}

            {availability.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" /> Weekly availability
                </p>
                <ul className="space-y-1 text-sm">
                  {availability.map((a) => (
                    <li key={a.id} className="flex items-baseline gap-2">
                      <span className="font-medium w-10 shrink-0">{DAY_LABELS[a.day_of_week]}</span>
                      <span className="text-muted-foreground">
                        {formatTimeSlot(a.start_time)} – {formatTimeSlot(a.end_time)}
                        {a.preferred_location ? ` · ${a.preferred_location}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ParticipantProfileDialog;
