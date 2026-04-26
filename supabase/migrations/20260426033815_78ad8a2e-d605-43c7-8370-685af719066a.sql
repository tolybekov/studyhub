-- Add notification email to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS notification_email text;

-- Enforce uniqueness, case-insensitively
CREATE UNIQUE INDEX IF NOT EXISTS profiles_notification_email_unique
  ON public.profiles (lower(notification_email))
  WHERE notification_email IS NOT NULL AND notification_email <> '';

-- Update handle_new_user to capture notification_email from signup metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  uname text;
  notify_email text;
BEGIN
  uname := COALESCE(
    NEW.raw_user_meta_data->>'username',
    split_part(NEW.email, '@', 1)
  );

  notify_email := NULLIF(NEW.raw_user_meta_data->>'notification_email', '');

  INSERT INTO public.profiles (id, full_name, username, major, class_level, notification_email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    uname,
    COALESCE(NEW.raw_user_meta_data->>'major', ''),
    COALESCE(NEW.raw_user_meta_data->>'class_level', ''),
    notify_email
  );
  RETURN NEW;
END;
$function$;