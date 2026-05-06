-- Remove overly permissive INSERT policies
DROP POLICY IF EXISTS "Service role can insert quiz results" ON public.quiz_results;
DROP POLICY IF EXISTS "Service role can insert logs" ON public.ai_usage_logs;

-- Replace with policies that deny direct browser inserts
-- (Edge Functions use Service Role Key which bypasses RLS entirely)
CREATE POLICY "Deny public insert quiz results" ON public.quiz_results
  FOR INSERT TO anon, authenticated
  WITH CHECK (false);

CREATE POLICY "Deny public insert ai usage logs" ON public.ai_usage_logs
  FOR INSERT TO anon, authenticated
  WITH CHECK (false);
