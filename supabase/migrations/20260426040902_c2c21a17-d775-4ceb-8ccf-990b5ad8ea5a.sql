-- 1. Add status/ended_at to study_groups
ALTER TABLE public.study_groups
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS ended_at timestamptz;

ALTER TABLE public.study_groups
  ADD CONSTRAINT study_groups_status_check
  CHECK (status IN ('active', 'completed'));

-- 2. Block joins / waitlist on completed groups via trigger
CREATE OR REPLACE FUNCTION public.block_join_completed_group()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  s text;
BEGIN
  SELECT status INTO s FROM public.study_groups WHERE id = NEW.group_id;
  IF s = 'completed' THEN
    RAISE EXCEPTION 'Cannot join or waitlist a completed study group';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_join_completed ON public.study_group_participants;
CREATE TRIGGER prevent_join_completed
  BEFORE INSERT ON public.study_group_participants
  FOR EACH ROW EXECUTE FUNCTION public.block_join_completed_group();

DROP TRIGGER IF EXISTS prevent_waitlist_completed ON public.study_group_waitlist;
CREATE TRIGGER prevent_waitlist_completed
  BEFORE INSERT ON public.study_group_waitlist
  FOR EACH ROW EXECUTE FUNCTION public.block_join_completed_group();

-- 3. Helper: was a user a member (host or participant) of a group?
CREATE OR REPLACE FUNCTION public.was_group_member(_group_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.study_groups g
    WHERE g.id = _group_id AND g.creator_id = _user_id
  ) OR EXISTS (
    SELECT 1 FROM public.study_group_participants p
    WHERE p.group_id = _group_id AND p.user_id = _user_id
  )
$$;

-- 4. Ratings table
CREATE TABLE IF NOT EXISTS public.study_group_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  study_group_id uuid NOT NULL,
  rater_id uuid NOT NULL,
  rated_user_id uuid NOT NULL,
  rating integer NOT NULL,
  feedback text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rating_range CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT no_self_rating CHECK (rater_id <> rated_user_id),
  CONSTRAINT unique_rating UNIQUE (study_group_id, rater_id, rated_user_id)
);

CREATE INDEX IF NOT EXISTS idx_ratings_rater ON public.study_group_ratings(rater_id);
CREATE INDEX IF NOT EXISTS idx_ratings_rated ON public.study_group_ratings(rated_user_id);
CREATE INDEX IF NOT EXISTS idx_ratings_group ON public.study_group_ratings(study_group_id);

ALTER TABLE public.study_group_ratings ENABLE ROW LEVEL SECURITY;

-- Privacy: users can only see ratings they themselves wrote
CREATE POLICY "Raters can view own ratings"
  ON public.study_group_ratings
  FOR SELECT
  TO authenticated
  USING (rater_id = auth.uid());

-- Users can insert ratings only if:
--  - they are the rater
--  - the group is completed
--  - both rater and rated_user were members of the group
CREATE POLICY "Members can rate other members of completed group"
  ON public.study_group_ratings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    rater_id = auth.uid()
    AND rater_id <> rated_user_id
    AND EXISTS (
      SELECT 1 FROM public.study_groups g
      WHERE g.id = study_group_id AND g.status = 'completed'
    )
    AND public.was_group_member(study_group_id, rater_id)
    AND public.was_group_member(study_group_id, rated_user_id)
  );

CREATE POLICY "Raters can update own ratings"
  ON public.study_group_ratings
  FOR UPDATE
  TO authenticated
  USING (rater_id = auth.uid())
  WITH CHECK (rater_id = auth.uid());

CREATE POLICY "Raters can delete own ratings"
  ON public.study_group_ratings
  FOR DELETE
  TO authenticated
  USING (rater_id = auth.uid());