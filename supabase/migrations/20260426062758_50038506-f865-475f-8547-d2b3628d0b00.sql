-- Study groups: add cancelled_at column
ALTER TABLE public.study_groups
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

-- Events: lifecycle columns
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

-- Update block_join trigger for study groups: include cancelled
CREATE OR REPLACE FUNCTION public.block_join_completed_group()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  s text;
BEGIN
  SELECT status INTO s FROM public.study_groups WHERE id = NEW.group_id;
  IF s = 'completed' THEN
    RAISE EXCEPTION 'Cannot join or waitlist a completed study group';
  END IF;
  IF s = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot join or waitlist a cancelled study group';
  END IF;
  RETURN NEW;
END;
$function$;

-- Block joining completed/cancelled events
CREATE OR REPLACE FUNCTION public.block_join_inactive_event()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  s text;
BEGIN
  SELECT status INTO s FROM public.events WHERE id = NEW.event_id;
  IF s = 'completed' THEN
    RAISE EXCEPTION 'Cannot join a completed event';
  END IF;
  IF s = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot join a cancelled event';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS block_join_inactive_event_trg ON public.event_participants;
CREATE TRIGGER block_join_inactive_event_trg
BEFORE INSERT ON public.event_participants
FOR EACH ROW EXECUTE FUNCTION public.block_join_inactive_event();