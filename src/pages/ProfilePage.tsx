import { useEffect, useState } from "react";
import { useProfile, useUpdateProfile, type Profile } from "@/hooks/useProfile";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Loader2, Pencil, X } from "lucide-react";
import WeeklyAvailability from "@/components/WeeklyAvailability";
import HistorySection from "@/components/HistorySection";

const FIELD_LABELS: Record<keyof Omit<Profile, "id" | "username">, string> = {
  full_name: "Full name",
  notification_email: "Notification Email",
  major: "Major",
  class_level: "Year / class level",
  courses: "Courses",
  preferred_study_times: "Preferred study times",
  preferred_study_style: "Preferred study style",
  location_preference: "Location preference",
  bio: "Bio",
};

const FIELD_HINTS: Partial<Record<keyof Profile, string>> = {
  notification_email: "example@gmail.com — used for waitlist alerts",
  courses: "Comma-separated, e.g. CS 201, MATH 152, PHYS 110",
  preferred_study_times: "e.g. Weekday evenings, Sunday afternoons",
  preferred_study_style: "e.g. Quiet focus, group discussion, flashcards",
  location_preference: "e.g. Library, coffee shop, dorm common room",
};

const ProfilePage = () => {
  const { data: profile, isLoading } = useProfile();
  const update = useUpdateProfile();

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Profile | null>(null);

  useEffect(() => {
    if (profile && !form) setForm(profile);
  }, [profile, form]);

  if (isLoading || !profile || !form) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const handleChange = (key: keyof Profile, value: string) =>
    setForm({ ...form, [key]: value });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const notify = (form.notification_email || "").trim();
    if (notify && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(notify)) {
      alert("Please enter a valid notification email.");
      return;
    }
    await update.mutateAsync({ ...form, notification_email: notify });
    setEditing(false);
  };

  const handleCancel = () => {
    setForm(profile);
    setEditing(false);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Used to recommend study groups and matches.
          </p>
        </div>
      </div>

      <Tabs defaultValue="info" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="info">Profile Info</TabsTrigger>
          <TabsTrigger value="availability">Availability</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="info" className="mt-4">
          <Card className="p-6">
            <div className="flex items-center justify-between mb-6 pb-6 border-b border-border">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xl font-semibold">
                  {(profile.full_name || profile.username).slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <h2 className="text-lg font-semibold">
                    {profile.full_name || profile.username}
                  </h2>
                  <p className="text-sm text-muted-foreground">@{profile.username}</p>
                </div>
              </div>
              {!editing ? (
                <Button onClick={() => setEditing(true)} variant="outline" size="sm">
                  <Pencil className="w-4 h-4 mr-2" /> Edit
                </Button>
              ) : (
                <Button onClick={handleCancel} variant="ghost" size="sm">
                  <X className="w-4 h-4 mr-2" /> Cancel
                </Button>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSave} className="space-y-4">
                {(Object.keys(FIELD_LABELS) as (keyof typeof FIELD_LABELS)[]).map((key) => (
                  <div key={key} className="space-y-1.5">
                    <Label htmlFor={key}>{FIELD_LABELS[key]}</Label>
                    {key === "bio" ? (
                      <Textarea
                        id={key}
                        rows={3}
                        value={form[key] || ""}
                        onChange={(e) => handleChange(key, e.target.value)}
                        placeholder={FIELD_HINTS[key]}
                      />
                    ) : (
                      <Input
                        id={key}
                        type={key === "notification_email" ? "email" : "text"}
                        value={form[key] || ""}
                        onChange={(e) => handleChange(key, e.target.value)}
                        placeholder={FIELD_HINTS[key]}
                      />
                    )}
                  </div>
                ))}

                <Button type="submit" disabled={update.isPending} className="w-full">
                  {update.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Save changes
                </Button>
              </form>
            ) : (
              <dl className="space-y-4">
                {(Object.keys(FIELD_LABELS) as (keyof typeof FIELD_LABELS)[]).map((key) => (
                  <div key={key}>
                    <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      {FIELD_LABELS[key]}
                    </dt>
                    <dd className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">
                      {profile[key] || (
                        <span className="text-muted-foreground italic">Not set</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="availability" className="mt-4">
          <Card className="p-6">
            <div className="mb-4">
              <h2 className="text-lg font-semibold">Weekly availability</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Mark when and where you're free. Used to recommend matching study groups.
              </p>
            </div>
            <WeeklyAvailability />
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <div className="mb-4">
            <h2 className="text-lg font-semibold">History</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Past study groups and events. Rate participants if you missed it earlier.
            </p>
          </div>
          <HistorySection />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ProfilePage;
