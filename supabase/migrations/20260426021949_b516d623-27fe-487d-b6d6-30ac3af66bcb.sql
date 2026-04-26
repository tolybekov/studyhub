-- Table for AI-generated schedules
CREATE TABLE public.ai_generated_schedules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  item_type TEXT NOT NULL CHECK (item_type IN ('study_group', 'event')),
  item_id UUID NOT NULL,
  creator_id UUID NOT NULL,
  ai_provider TEXT NOT NULL DEFAULT 'Gemini',
  generated_text TEXT NOT NULL DEFAULT '',
  generated_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_schedules_item ON public.ai_generated_schedules(item_type, item_id);

ALTER TABLE public.ai_generated_schedules ENABLE ROW LEVEL SECURITY;

-- Helper function: is the current user the host of this item?
CREATE OR REPLACE FUNCTION public.is_item_host(_item_type text, _item_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _item_type = 'study_group' THEN EXISTS (
      SELECT 1 FROM public.study_groups WHERE id = _item_id AND creator_id = auth.uid()
    )
    WHEN _item_type = 'event' THEN EXISTS (
      SELECT 1 FROM public.events WHERE id = _item_id AND creator_id = auth.uid()
    )
    ELSE false
  END
$$;

CREATE POLICY "Authenticated can view AI schedules"
ON public.ai_generated_schedules FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Host can insert AI schedules"
ON public.ai_generated_schedules FOR INSERT
TO authenticated
WITH CHECK (
  creator_id = auth.uid()
  AND public.is_item_host(item_type, item_id)
);

CREATE POLICY "Host can update AI schedules"
ON public.ai_generated_schedules FOR UPDATE
TO authenticated
USING (creator_id = auth.uid() AND public.is_item_host(item_type, item_id))
WITH CHECK (creator_id = auth.uid() AND public.is_item_host(item_type, item_id));

CREATE POLICY "Host can delete AI schedules"
ON public.ai_generated_schedules FOR DELETE
TO authenticated
USING (creator_id = auth.uid() AND public.is_item_host(item_type, item_id));

CREATE TRIGGER update_ai_schedules_updated_at
BEFORE UPDATE ON public.ai_generated_schedules
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();