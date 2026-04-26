DROP POLICY IF EXISTS "Members can rate other members of completed group" ON public.study_group_ratings;

CREATE POLICY "Members can rate other members of past group"
ON public.study_group_ratings
FOR INSERT
TO authenticated
WITH CHECK (
  rater_id = auth.uid()
  AND rater_id <> rated_user_id
  AND EXISTS (
    SELECT 1 FROM public.study_groups g
    WHERE g.id = study_group_ratings.study_group_id
      AND g.status <> 'cancelled'
      AND (
        g.status = 'completed'
        OR ((g.date::timestamp + g.end_time::time) <= now())
      )
  )
  AND was_group_member(study_group_id, rater_id)
  AND was_group_member(study_group_id, rated_user_id)
);