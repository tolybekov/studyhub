-- Study groups: rename time -> start_time and add end_time
ALTER TABLE public.study_groups RENAME COLUMN "time" TO start_time;
ALTER TABLE public.study_groups ADD COLUMN end_time time without time zone;
UPDATE public.study_groups SET end_time = (start_time + interval '1 hour')::time WHERE end_time IS NULL;
ALTER TABLE public.study_groups ALTER COLUMN end_time SET NOT NULL;

-- Events: rename time -> start_time and add end_time
ALTER TABLE public.events RENAME COLUMN "time" TO start_time;
ALTER TABLE public.events ADD COLUMN end_time time without time zone;
UPDATE public.events SET end_time = (start_time + interval '1 hour')::time WHERE end_time IS NULL;
ALTER TABLE public.events ALTER COLUMN end_time SET NOT NULL;

-- Validation trigger: end_time must be after start_time
CREATE OR REPLACE FUNCTION public.validate_time_range()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.end_time <= NEW.start_time THEN
    RAISE EXCEPTION 'end_time must be after start_time';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER study_groups_validate_time_range
BEFORE INSERT OR UPDATE ON public.study_groups
FOR EACH ROW EXECUTE FUNCTION public.validate_time_range();

CREATE TRIGGER events_validate_time_range
BEFORE INSERT OR UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.validate_time_range();

-- Profile availability table
CREATE TABLE public.profile_availability (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  day_of_week SMALLINT NOT NULL,
  start_time TIME WITHOUT TIME ZONE NOT NULL,
  end_time TIME WITHOUT TIME ZONE NOT NULL,
  preferred_location TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.profile_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view availability"
ON public.profile_availability FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Users can insert own availability"
ON public.profile_availability FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own availability"
ON public.profile_availability FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can delete own availability"
ON public.profile_availability FOR DELETE
TO authenticated
USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.validate_availability_range()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.end_time <= NEW.start_time THEN
    RAISE EXCEPTION 'end_time must be after start_time';
  END IF;
  IF NEW.day_of_week < 0 OR NEW.day_of_week > 6 THEN
    RAISE EXCEPTION 'day_of_week must be between 0 and 6';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER availability_validate
BEFORE INSERT OR UPDATE ON public.profile_availability
FOR EACH ROW EXECUTE FUNCTION public.validate_availability_range();

CREATE INDEX idx_profile_availability_user ON public.profile_availability(user_id);
CREATE INDEX idx_profile_availability_day ON public.profile_availability(day_of_week);