-- =========================================================
-- 1. DROP all Retrofly tables and the old profiles table
-- =========================================================
DROP TABLE IF EXISTS public.action_items CASCADE;
DROP TABLE IF EXISTS public.response_comments CASCADE;
DROP TABLE IF EXISTS public.response_upvotes CASCADE;
DROP TABLE IF EXISTS public.responses CASCADE;
DROP TABLE IF EXISTS public.response_groups CASCADE;
DROP TABLE IF EXISTS public.retro_questions CASCADE;
DROP TABLE IF EXISTS public.retro_participants CASCADE;
DROP TABLE IF EXISTS public.timeline_entries CASCADE;
DROP TABLE IF EXISTS public.top3_entries CASCADE;
DROP TABLE IF EXISTS public.retros CASCADE;
DROP TABLE IF EXISTS public.projects CASCADE;
DROP TABLE IF EXISTS public.teams CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- Drop legacy enum types if present
DROP TYPE IF EXISTS public.action_item_status CASCADE;
DROP TYPE IF EXISTS public.retro_status CASCADE;

-- Drop legacy validation functions (handle_new_user will be re-created below)
DROP FUNCTION IF EXISTS public.validate_retro_format() CASCADE;
DROP FUNCTION IF EXISTS public.validate_sentiment() CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- =========================================================
-- 2. PROFILES (one row per auth user)
-- =========================================================
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  username text UNIQUE NOT NULL,
  major text DEFAULT '',
  class_level text DEFAULT '',
  courses text DEFAULT '',
  preferred_study_times text DEFAULT '',
  preferred_study_style text DEFAULT '',
  location_preference text DEFAULT '',
  bio text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view all profiles"
  ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- =========================================================
-- 3. STUDY GROUPS
-- =========================================================
CREATE TABLE public.study_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject text NOT NULL,
  topic text NOT NULL DEFAULT '',
  date date NOT NULL,
  time time NOT NULL,
  location text NOT NULL DEFAULT '',
  max_participants integer NOT NULL DEFAULT 6 CHECK (max_participants > 0),
  description text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_study_groups_date ON public.study_groups(date);
CREATE INDEX idx_study_groups_creator ON public.study_groups(creator_id);

ALTER TABLE public.study_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view all study groups"
  ON public.study_groups FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated can create study groups"
  ON public.study_groups FOR INSERT TO authenticated
  WITH CHECK (creator_id = auth.uid());

CREATE POLICY "Creator can update study groups"
  ON public.study_groups FOR UPDATE TO authenticated
  USING (creator_id = auth.uid()) WITH CHECK (creator_id = auth.uid());

CREATE POLICY "Creator can delete study groups"
  ON public.study_groups FOR DELETE TO authenticated
  USING (creator_id = auth.uid());

CREATE TRIGGER study_groups_updated_at
  BEFORE UPDATE ON public.study_groups
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- =========================================================
-- 4. STUDY GROUP PARTICIPANTS
-- =========================================================
CREATE TABLE public.study_group_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.study_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, user_id)
);

CREATE INDEX idx_sgp_group ON public.study_group_participants(group_id);
CREATE INDEX idx_sgp_user ON public.study_group_participants(user_id);

ALTER TABLE public.study_group_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view participants"
  ON public.study_group_participants FOR SELECT TO authenticated USING (true);

-- Block creator from joining their own group
CREATE POLICY "Users can join groups they don't host"
  ON public.study_group_participants FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND NOT EXISTS (
      SELECT 1 FROM public.study_groups g
      WHERE g.id = group_id AND g.creator_id = auth.uid()
    )
  );

CREATE POLICY "Users can leave groups"
  ON public.study_group_participants FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- =========================================================
-- 5. EVENTS
-- =========================================================
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  date date NOT NULL,
  time time NOT NULL,
  location text NOT NULL DEFAULT '',
  description text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_events_date ON public.events(date);
CREATE INDEX idx_events_creator ON public.events(creator_id);

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view events"
  ON public.events FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated can create events"
  ON public.events FOR INSERT TO authenticated
  WITH CHECK (creator_id = auth.uid());

CREATE POLICY "Creator can update events"
  ON public.events FOR UPDATE TO authenticated
  USING (creator_id = auth.uid()) WITH CHECK (creator_id = auth.uid());

CREATE POLICY "Creator can delete events"
  ON public.events FOR DELETE TO authenticated
  USING (creator_id = auth.uid());

CREATE TRIGGER events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- =========================================================
-- 6. EVENT PARTICIPANTS
-- =========================================================
CREATE TABLE public.event_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

CREATE INDEX idx_ep_event ON public.event_participants(event_id);
CREATE INDEX idx_ep_user ON public.event_participants(user_id);

ALTER TABLE public.event_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view event participants"
  ON public.event_participants FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can join events they don't host"
  ON public.event_participants FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND NOT EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_id AND e.creator_id = auth.uid()
    )
  );

CREATE POLICY "Users can leave events"
  ON public.event_participants FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- =========================================================
-- 7. AUTO-CREATE PROFILE ON SIGNUP
-- =========================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uname text;
BEGIN
  uname := COALESCE(
    NEW.raw_user_meta_data->>'username',
    split_part(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, full_name, username, major, class_level)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    uname,
    COALESCE(NEW.raw_user_meta_data->>'major', ''),
    COALESCE(NEW.raw_user_meta_data->>'class_level', '')
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
