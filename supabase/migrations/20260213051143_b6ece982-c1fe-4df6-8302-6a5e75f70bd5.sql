
-- Allow anyone to read app_settings (non-sensitive config like chat/test availability)
CREATE POLICY "Anyone can read app settings"
  ON public.app_settings
  FOR SELECT
  USING (true);
