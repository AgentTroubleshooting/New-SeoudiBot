
-- Drop the broken RESTRICTIVE select policy
DROP POLICY IF EXISTS "Anyone can read app settings" ON public.app_settings;

-- Create a PERMISSIVE select policy so agents can actually read settings
CREATE POLICY "Public read app settings"
  ON public.app_settings
  FOR SELECT
  TO public
  USING (true);
