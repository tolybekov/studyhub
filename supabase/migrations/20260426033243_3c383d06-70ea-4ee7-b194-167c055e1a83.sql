-- Waitlist for full study groups
CREATE TABLE public.study_group_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  user_id uuid NOT NULL,
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, user_id)
);

CREATE INDEX idx_study_group_waitlist_group ON public.study_group_waitlist(group_id, created_at);

ALTER TABLE public.study_group_waitlist ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated can view (needed to compute position / count)
CREATE POLICY "Authenticated can view waitlist"
  ON public.study_group_waitlist
  FOR SELECT
  TO authenticated
  USING (true);

-- Users can add themselves, but not if they host the group
CREATE POLICY "Users can join waitlist they don't host"
  ON public.study_group_waitlist
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND NOT EXISTS (
      SELECT 1 FROM public.study_groups g
      WHERE g.id = study_group_waitlist.group_id
        AND g.creator_id = auth.uid()
    )
  );

-- Users can remove themselves; hosts can remove anyone from their group's waitlist
CREATE POLICY "Users can leave waitlist or host can remove"
  ON public.study_group_waitlist
  FOR DELETE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.study_groups g
      WHERE g.id = study_group_waitlist.group_id
        AND g.creator_id = auth.uid()
    )
  );

-- Allow updates to notified_at by host (used by edge function via service role anyway)
CREATE POLICY "Host can update waitlist entries"
  ON public.study_group_waitlist
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.study_groups g
      WHERE g.id = study_group_waitlist.group_id
        AND g.creator_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.study_groups g
      WHERE g.id = study_group_waitlist.group_id
        AND g.creator_id = auth.uid()
    )
  );