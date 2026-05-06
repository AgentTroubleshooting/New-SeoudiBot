
-- Add policies to tables with RLS enabled but no policies

-- ai_usage_logs: Only admins can read, anyone (service role) can insert
CREATE POLICY "Admins can read usage logs"
  ON public.ai_usage_logs
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Service role can insert logs"
  ON public.ai_usage_logs
  FOR INSERT
  WITH CHECK (true);

-- question_analytics: Only admins can read/write
CREATE POLICY "Admins can read analytics"
  ON public.question_analytics
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can create analytics"
  ON public.question_analytics
  FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update analytics"
  ON public.question_analytics
  FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete analytics"
  ON public.question_analytics
  FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- quiz_results: Only admins can read, service role can insert
CREATE POLICY "Admins can read quiz results"
  ON public.quiz_results
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Service role can insert quiz results"
  ON public.quiz_results
  FOR INSERT
  WITH CHECK (true);
