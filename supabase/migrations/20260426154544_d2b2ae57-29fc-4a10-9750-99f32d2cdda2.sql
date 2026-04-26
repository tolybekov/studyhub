-- Notifications table
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('waitlist', 'rating', 'upcoming', 'system')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_label TEXT,
  action_link TEXT,
  related_group_id UUID,
  related_event_id UUID,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread
  ON public.notifications (user_id) WHERE read = false;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Recipient can read their own
CREATE POLICY "Users can view own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Recipient can mark as read / unread
CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Recipient can dismiss / delete
CREATE POLICY "Users can delete own notifications"
  ON public.notifications FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- Any authenticated user can create notifications (for cross-user system events
-- like waitlist promotions and host-initiated session changes). The recipient
-- (user_id) can be anyone; the creator does not need to match.
CREATE POLICY "Authenticated can insert notifications"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;

-- Trigger: when a study group is marked completed, notify host + members to rate
CREATE OR REPLACE FUNCTION public.notify_group_completed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  group_label TEXT;
BEGIN
  IF NEW.status = 'completed' AND COALESCE(OLD.status, '') <> 'completed' THEN
    group_label := COALESCE(NEW.subject, 'Study group');
    IF NEW.topic IS NOT NULL AND NEW.topic <> '' THEN
      group_label := group_label || ' — ' || NEW.topic;
    END IF;

    -- Notify the host
    INSERT INTO public.notifications (user_id, type, title, message, action_label, action_link, related_group_id)
    VALUES (
      NEW.creator_id,
      'rating',
      'Your study session is complete',
      'Please rate your group: ' || group_label || '.',
      'Rate Now',
      '/groups',
      NEW.id
    );

    -- Notify all participants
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
        '/groups',
        NEW.id
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_group_completed
AFTER UPDATE ON public.study_groups
FOR EACH ROW
EXECUTE FUNCTION public.notify_group_completed();

-- Trigger: when a study group's date / time / location changes, notify members
CREATE OR REPLACE FUNCTION public.notify_group_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  group_label TEXT;
  changed BOOLEAN := false;
BEGIN
  -- Only notify on meaningful changes; ignore status transitions handled elsewhere.
  IF (NEW.date IS DISTINCT FROM OLD.date)
     OR (NEW.start_time IS DISTINCT FROM OLD.start_time)
     OR (NEW.end_time IS DISTINCT FROM OLD.end_time)
     OR (NEW.location IS DISTINCT FROM OLD.location) THEN
    changed := true;
  END IF;

  IF NOT changed THEN
    RETURN NEW;
  END IF;

  -- Skip if the group is no longer active (cancelled / completed)
  IF NEW.status <> 'active' THEN
    RETURN NEW;
  END IF;

  group_label := COALESCE(NEW.subject, 'Study group');
  IF NEW.topic IS NOT NULL AND NEW.topic <> '' THEN
    group_label := group_label || ' — ' || NEW.topic;
  END IF;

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
      '/groups',
      NEW.id
    );
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_group_updated
AFTER UPDATE ON public.study_groups
FOR EACH ROW
EXECUTE FUNCTION public.notify_group_updated();