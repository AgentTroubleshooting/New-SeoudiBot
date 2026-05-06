
-- Add INSERT/UPDATE/DELETE policies with correct syntax
-- INSERT uses WITH CHECK, UPDATE/DELETE use USING

-- test_questions policies
CREATE POLICY "Admins can create questions"
  ON public.test_questions
  FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update questions"
  ON public.test_questions
  FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete questions"
  ON public.test_questions
  FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- test_attempts policies
CREATE POLICY "Admins can insert test attempts"
  ON public.test_attempts
  FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update test attempts"
  ON public.test_attempts
  FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- simulation_sessions policies
CREATE POLICY "Only admins can insert simulation sessions"
  ON public.simulation_sessions
  FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Only admins can update simulation sessions"
  ON public.simulation_sessions
  FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Only admins can delete simulation sessions"
  ON public.simulation_sessions
  FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));
