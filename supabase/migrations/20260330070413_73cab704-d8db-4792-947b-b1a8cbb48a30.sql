
-- Magazine chat sessions
CREATE TABLE public.magazine_chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  magazine_id uuid REFERENCES public.magazines(id) ON DELETE CASCADE,
  employee_name text,
  employee_code text,
  started_at timestamptz NOT NULL DEFAULT now(),
  total_messages integer DEFAULT 0
);

ALTER TABLE public.magazine_chat_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all magazine chat sessions" ON public.magazine_chat_sessions
  FOR SELECT TO public USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Anyone can insert magazine chat sessions" ON public.magazine_chat_sessions
  FOR INSERT TO public WITH CHECK (true);

CREATE POLICY "Anyone can update own magazine chat sessions" ON public.magazine_chat_sessions
  FOR UPDATE TO public USING (true);

-- Magazine chat messages
CREATE TABLE public.magazine_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES public.magazine_chat_sessions(id) ON DELETE CASCADE NOT NULL,
  role text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.magazine_chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all magazine chat messages" ON public.magazine_chat_messages
  FOR SELECT TO public USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Anyone can insert magazine chat messages" ON public.magazine_chat_messages
  FOR INSERT TO public WITH CHECK (true);

-- Magazine chat feedback
CREATE TABLE public.magazine_chat_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES public.magazine_chat_sessions(id) ON DELETE SET NULL,
  message_id uuid,
  employee_name text,
  employee_code text,
  question text NOT NULL,
  answer text NOT NULL,
  user_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.magazine_chat_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all magazine feedback" ON public.magazine_chat_feedback
  FOR SELECT TO public USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Anyone can insert magazine feedback" ON public.magazine_chat_feedback
  FOR INSERT TO public WITH CHECK (
    question IS NOT NULL AND length(trim(question)) > 0 AND
    answer IS NOT NULL AND length(trim(answer)) > 0
  );

CREATE POLICY "Admins can delete magazine feedback" ON public.magazine_chat_feedback
  FOR DELETE TO public USING (has_role(auth.uid(), 'admin'::app_role));

-- Auto-increment message count
CREATE OR REPLACE FUNCTION public.update_magazine_session_message_count()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  UPDATE public.magazine_chat_sessions 
  SET total_messages = total_messages + 1 
  WHERE id = NEW.session_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER increment_magazine_chat_count
  AFTER INSERT ON public.magazine_chat_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_magazine_session_message_count();
