
CREATE TABLE public.manual_schedule_blocks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  item_type TEXT NOT NULL CHECK (item_type IN ('study_group', 'event')),
  item_id UUID NOT NULL,
  creator_id UUID NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_manual_schedule_item ON public.manual_schedule_blocks (item_type, item_id);

ALTER TABLE public.manual_schedule_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view manual schedule blocks"
ON public.manual_schedule_blocks
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Host can insert manual schedule blocks"
ON public.manual_schedule_blocks
FOR INSERT
TO authenticated
WITH CHECK (creator_id = auth.uid() AND public.is_item_host(item_type, item_id));

CREATE POLICY "Host can update manual schedule blocks"
ON public.manual_schedule_blocks
FOR UPDATE
TO authenticated
USING (creator_id = auth.uid() AND public.is_item_host(item_type, item_id))
WITH CHECK (creator_id = auth.uid() AND public.is_item_host(item_type, item_id));

CREATE POLICY "Host can delete manual schedule blocks"
ON public.manual_schedule_blocks
FOR DELETE
TO authenticated
USING (creator_id = auth.uid() AND public.is_item_host(item_type, item_id));

-- Validation: end_time after start_time
CREATE OR REPLACE FUNCTION public.validate_manual_schedule_block()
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

CREATE TRIGGER validate_manual_schedule_block_trg
BEFORE INSERT OR UPDATE ON public.manual_schedule_blocks
FOR EACH ROW EXECUTE FUNCTION public.validate_manual_schedule_block();

CREATE TRIGGER manual_schedule_blocks_updated_at
BEFORE UPDATE ON public.manual_schedule_blocks
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
