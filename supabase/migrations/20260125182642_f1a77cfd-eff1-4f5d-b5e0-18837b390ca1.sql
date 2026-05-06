-- Create question bank table for tests
CREATE TABLE public.test_questions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  question_text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  option_e TEXT NOT NULL,
  correct_answer TEXT NOT NULL CHECK (correct_answer IN ('a', 'b', 'c', 'd', 'e')),
  category TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create test attempts table to store results
CREATE TABLE public.test_attempts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_name TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  completed_at TIMESTAMP WITH TIME ZONE,
  questions_data JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers_data JSONB NOT NULL DEFAULT '[]'::jsonb,
  score INTEGER DEFAULT 0,
  total_questions INTEGER DEFAULT 20,
  correct_count INTEGER DEFAULT 0,
  wrong_count INTEGER DEFAULT 0,
  no_answer_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed'))
);

-- Enable RLS
ALTER TABLE public.test_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_attempts ENABLE ROW LEVEL SECURITY;

-- RLS policies for test_questions (public read, admin manage)
CREATE POLICY "Anyone can read active questions"
  ON public.test_questions FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admins can manage questions"
  ON public.test_questions FOR ALL
  USING (has_role(auth.uid(), 'admin'));

-- RLS policies for test_attempts (anyone can insert/read)
CREATE POLICY "Anyone can insert test attempts"
  ON public.test_attempts FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can read test attempts"
  ON public.test_attempts FOR SELECT
  USING (true);

CREATE POLICY "Anyone can update test attempts"
  ON public.test_attempts FOR UPDATE
  USING (true);