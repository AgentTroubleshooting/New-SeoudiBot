
-- Branch regions data table
CREATE TABLE public.branch_regions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    governorate TEXT NOT NULL DEFAULT '',
    neighborhood TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    branch TEXT NOT NULL DEFAULT '',
    delivery_times JSONB DEFAULT '[]'::jsonb,
    source TEXT DEFAULT 'branches',
    search_text_normalized TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Normalize search text trigger
CREATE OR REPLACE FUNCTION public.normalize_branch_region_search()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  raw_text text;
BEGIN
  raw_text := COALESCE(NEW.governorate, '') || ' ' || COALESCE(NEW.neighborhood, '') || ' ' || COALESCE(NEW.region, '') || ' ' || COALESCE(NEW.branch, '');
  raw_text := lower(raw_text);
  raw_text := replace(raw_text, 'أ', 'ا');
  raw_text := replace(raw_text, 'إ', 'ا');
  raw_text := replace(raw_text, 'آ', 'ا');
  raw_text := replace(raw_text, 'ٱ', 'ا');
  raw_text := replace(raw_text, 'ء', '');
  raw_text := replace(raw_text, 'ة', 'ه');
  raw_text := replace(raw_text, 'ى', 'ي');
  raw_text := replace(raw_text, 'ؤ', 'و');
  raw_text := replace(raw_text, 'ئ', 'ي');
  raw_text := regexp_replace(raw_text, '[ًٌٍَُِّْـ]', '', 'g');
  raw_text := regexp_replace(raw_text, '[()[\]{}|/\\,:;.!?؟،"''`~@#$%^&*+=<>_-]', ' ', 'g');
  raw_text := regexp_replace(raw_text, '\s+', ' ', 'g');
  raw_text := trim(raw_text);
  NEW.search_text_normalized := raw_text;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_normalize_branch_region_search
BEFORE INSERT OR UPDATE ON public.branch_regions
FOR EACH ROW EXECUTE FUNCTION public.normalize_branch_region_search();

-- Branch chat sessions
CREATE TABLE public.branch_chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_name TEXT,
    employee_code TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    total_messages INT DEFAULT 0
);

-- Branch chat messages
CREATE TABLE public.branch_chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.branch_chat_sessions(id) ON DELETE CASCADE NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Auto-increment message count
CREATE OR REPLACE FUNCTION public.update_branch_session_message_count()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.branch_chat_sessions 
  SET total_messages = total_messages + 1 
  WHERE id = NEW.session_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_branch_msg_count
AFTER INSERT ON public.branch_chat_messages
FOR EACH ROW EXECUTE FUNCTION public.update_branch_session_message_count();

-- Branch chat feedback
CREATE TABLE public.branch_chat_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.branch_chat_sessions(id),
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    user_note TEXT,
    employee_name TEXT,
    employee_code TEXT,
    message_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: Allow anonymous access (same pattern as other tables)
ALTER TABLE public.branch_regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_chat_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on branch_regions" ON public.branch_regions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on branch_chat_sessions" ON public.branch_chat_sessions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on branch_chat_messages" ON public.branch_chat_messages FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on branch_chat_feedback" ON public.branch_chat_feedback FOR ALL USING (true) WITH CHECK (true);
