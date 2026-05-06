
-- Remove public read policy from quiz_results
DROP POLICY IF EXISTS "Allow public read quiz_results" ON public.quiz_results;
