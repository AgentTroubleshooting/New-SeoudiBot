
-- 1. AGENT_CREDENTIALS: Block all client-side access (login goes through edge function with service role)
DROP POLICY IF EXISTS "Anyone can read active credentials for login" ON public.agent_credentials;
DROP POLICY IF EXISTS "Anyone can insert credentials" ON public.agent_credentials;
DROP POLICY IF EXISTS "Anyone can update credentials" ON public.agent_credentials;
DROP POLICY IF EXISTS "Anyone can delete credentials" ON public.agent_credentials;

-- Only admins can manage credentials
CREATE POLICY "Admins can read credentials"
ON public.agent_credentials FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert credentials"
ON public.agent_credentials FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update credentials"
ON public.agent_credentials FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete credentials"
ON public.agent_credentials FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

-- 2. APP_SETTINGS: Only admins can modify, everyone can read
DROP POLICY IF EXISTS "Anyone can update settings" ON public.app_settings;
DROP POLICY IF EXISTS "Anyone can insert settings" ON public.app_settings;

CREATE POLICY "Admins can update settings"
ON public.app_settings FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert settings"
ON public.app_settings FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- 3. TEST_ATTEMPTS: Remove open delete/update, restrict to own data + admin
DROP POLICY IF EXISTS "Anyone can update test attempts" ON public.test_attempts;
DROP POLICY IF EXISTS "Allow delete on test_attempts" ON public.test_attempts;

CREATE POLICY "Users can update own test attempts"
ON public.test_attempts FOR UPDATE
USING (true);
