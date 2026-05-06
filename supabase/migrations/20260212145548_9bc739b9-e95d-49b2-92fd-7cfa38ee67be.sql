
-- ============================================
-- Fix Critical RLS Policy Issues
-- ============================================

-- 1. Remove "Anyone can read settings" - only admins should read
DROP POLICY IF EXISTS "Anyone can read settings" ON public.app_settings;

-- 2. Fix test_questions - remove public read, add proper restrictions
DROP POLICY IF EXISTS "Anyone can read active questions" ON public.test_questions;

-- 3. Fix test_attempts - add proper access controls
DROP POLICY IF EXISTS "Anyone can read test attempts" ON public.test_attempts;
DROP POLICY IF EXISTS "Anyone can update test attempts" ON public.test_attempts;
DROP POLICY IF EXISTS "Anyone can insert test attempts" ON public.test_attempts;

-- 4. Fix simulation_sessions - remove public read
DROP POLICY IF EXISTS "Allow public read simulation_sessions" ON public.simulation_sessions;

-- ============================================
-- Create SECURE policies
-- ============================================

-- app_settings: Only admins can read/write
CREATE POLICY "Only admins can read settings"
  ON public.app_settings
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

-- test_questions: Only admins can read (no public access to answers!)
CREATE POLICY "Only admins can read questions"
  ON public.test_questions
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

-- test_attempts: Only the agent (via service role in edge function) or admins can access
CREATE POLICY "Admins can view all test attempts"
  ON public.test_attempts
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

-- test_attempts INSERT: Only allowed via service role in edge function
-- (no direct client access)

-- test_attempts UPDATE: Only allowed via service role in edge function
-- (no direct client access)

-- simulation_sessions: Only admins and the owning employee can read
CREATE POLICY "Employees can read own simulation sessions"
  ON public.simulation_sessions
  FOR SELECT
  USING (employee_id = (SELECT auth.uid()));

CREATE POLICY "Admins can read all simulation sessions"
  ON public.simulation_sessions
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));
