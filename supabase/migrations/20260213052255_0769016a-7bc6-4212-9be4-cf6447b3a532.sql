
-- Drop the conflicting admin-only SELECT policy
DROP POLICY IF EXISTS "Only admins can read settings" ON public.app_settings;
