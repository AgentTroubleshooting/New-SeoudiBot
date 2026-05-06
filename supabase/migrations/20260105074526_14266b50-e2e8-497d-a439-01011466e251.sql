-- Create employees table for tracking
CREATE TABLE public.employees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  employee_code TEXT UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create quiz_results table
CREATE TABLE public.quiz_results (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  score INTEGER NOT NULL,
  total_questions INTEGER NOT NULL,
  time_taken_seconds INTEGER,
  answers JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create simulation_sessions table
CREATE TABLE public.simulation_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  simulation_type TEXT NOT NULL, -- 'customer' or 'agent'
  scenario_type TEXT,
  messages JSONB NOT NULL DEFAULT '[]',
  evaluation JSONB,
  score INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create question_analytics table for tracking most asked questions
CREATE TABLE public.question_analytics (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  topic TEXT NOT NULL,
  question_text TEXT NOT NULL,
  times_asked INTEGER NOT NULL DEFAULT 1,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.simulation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_analytics ENABLE ROW LEVEL SECURITY;

-- Public read/write policies (no auth needed for internal tool)
CREATE POLICY "Allow public read employees" ON public.employees FOR SELECT USING (true);
CREATE POLICY "Allow public insert employees" ON public.employees FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update employees" ON public.employees FOR UPDATE USING (true);

CREATE POLICY "Allow public read quiz_results" ON public.quiz_results FOR SELECT USING (true);
CREATE POLICY "Allow public insert quiz_results" ON public.quiz_results FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow public read simulation_sessions" ON public.simulation_sessions FOR SELECT USING (true);
CREATE POLICY "Allow public insert simulation_sessions" ON public.simulation_sessions FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update simulation_sessions" ON public.simulation_sessions FOR UPDATE USING (true);

CREATE POLICY "Allow public read question_analytics" ON public.question_analytics FOR SELECT USING (true);
CREATE POLICY "Allow public insert question_analytics" ON public.question_analytics FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update question_analytics" ON public.question_analytics FOR UPDATE USING (true);

-- Create index for faster queries
CREATE INDEX idx_quiz_results_employee ON public.quiz_results(employee_id);
CREATE INDEX idx_simulation_sessions_employee ON public.simulation_sessions(employee_id);
CREATE INDEX idx_question_analytics_topic ON public.question_analytics(topic);

-- Create function to update updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create trigger for question_analytics
CREATE TRIGGER update_question_analytics_updated_at
BEFORE UPDATE ON public.question_analytics
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();