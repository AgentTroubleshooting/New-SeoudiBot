
-- Lock down test_questions: remove public read (will go through edge functions)
DROP POLICY IF EXISTS "Anyone can read active questions" ON public.test_questions;

-- Lock down test_attempts: remove all public access (will go through edge functions)
DROP POLICY IF EXISTS "Anyone can insert test attempts" ON public.test_attempts;
DROP POLICY IF EXISTS "Anyone can read test attempts" ON public.test_attempts;
DROP POLICY IF EXISTS "Users can update own test attempts" ON public.test_attempts;

-- Lock down ai_usage_logs: remove public access (will go through edge functions)
DROP POLICY IF EXISTS "Allow public insert ai_usage_logs" ON public.ai_usage_logs;
DROP POLICY IF EXISTS "Allow public read ai_usage_logs" ON public.ai_usage_logs;

-- Lock down question_analytics: remove public access (will go through edge functions)
DROP POLICY IF EXISTS "Allow public read question_analytics" ON public.question_analytics;
DROP POLICY IF EXISTS "Allow public insert question_analytics" ON public.question_analytics;
DROP POLICY IF EXISTS "Allow public update question_analytics" ON public.question_analytics;
