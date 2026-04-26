
-- Wipe all app data
TRUNCATE TABLE
  public.study_group_ratings,
  public.study_group_waitlist,
  public.study_group_participants,
  public.event_participants,
  public.manual_schedule_blocks,
  public.ai_generated_schedules,
  public.study_groups,
  public.events,
  public.profile_availability,
  public.user_roles,
  public.profiles
RESTART IDENTITY CASCADE;

-- Remove all auth users (this also removes their identities/sessions)
DELETE FROM auth.users;
