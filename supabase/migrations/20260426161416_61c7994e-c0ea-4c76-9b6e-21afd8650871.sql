-- Update notification triggers so action_link points to the specific session
CREATE OR REPLACE FUNCTION public.notify_group_completed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  rec RECORD;
  group_label TEXT;
  link TEXT;
BEGIN
  IF NEW.status = 'completed' AND COALESCE(OLD.status, '') <> 'completed' THEN
    group_label := COALESCE(NEW.subject, 'Study group');
    IF NEW.topic IS NOT NULL AND NEW.topic <> '' THEN
      group_label := group_label || ' — ' || NEW.topic;
    END IF;
    link := '/groups?group=' || NEW.id::text;

    INSERT INTO public.notifications (user_id, type, title, message, action_label, action_link, related_group_id)
    VALUES (
      NEW.creator_id,
      'rating',
      'Your study session is complete',
      'Please rate your group: ' || group_label || '.',
      'Rate Now',
      link,
      NEW.id
    );

    FOR rec IN
      SELECT user_id FROM public.study_group_participants WHERE group_id = NEW.id
    LOOP
      INSERT INTO public.notifications (user_id, type, title, message, action_label, action_link, related_group_id)
      VALUES (
        rec.user_id,
        'rating',
        'Your study session is complete',
        'Please rate your group: ' || group_label || '.',
        'Rate Now',
        link,
        NEW.id
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_group_updated()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  rec RECORD;
  group_label TEXT;
  changed BOOLEAN := false;
  link TEXT;
BEGIN
  IF (NEW.date IS DISTINCT FROM OLD.date)
     OR (NEW.start_time IS DISTINCT FROM OLD.start_time)
     OR (NEW.end_time IS DISTINCT FROM OLD.end_time)
     OR (NEW.location IS DISTINCT FROM OLD.location) THEN
    changed := true;
  END IF;

  IF NOT changed THEN RETURN NEW; END IF;
  IF NEW.status <> 'active' THEN RETURN NEW; END IF;

  group_label := COALESCE(NEW.subject, 'Study group');
  IF NEW.topic IS NOT NULL AND NEW.topic <> '' THEN
    group_label := group_label || ' — ' || NEW.topic;
  END IF;
  link := '/groups?group=' || NEW.id::text;

  FOR rec IN
    SELECT user_id FROM public.study_group_participants WHERE group_id = NEW.id
  LOOP
    INSERT INTO public.notifications (user_id, type, title, message, action_label, action_link, related_group_id)
    VALUES (
      rec.user_id,
      'upcoming',
      'Your session details were updated',
      'Details for ' || group_label || ' have changed. Open the group to see the latest.',
      'View Session',
      link,
      NEW.id
    );
  END LOOP;

  RETURN NEW;
END;
$function$;

-- Backfill existing notifications: set action_link to the per-session deep link
-- when we have the related_group_id but the current link is the generic /groups.
UPDATE public.notifications
SET action_link = '/groups?group=' || related_group_id::text
WHERE related_group_id IS NOT NULL
  AND (action_link IS NULL OR action_link = '/groups');
