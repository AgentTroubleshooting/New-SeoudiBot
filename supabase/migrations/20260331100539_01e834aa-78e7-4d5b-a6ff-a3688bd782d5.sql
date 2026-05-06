DROP POLICY "Anyone can read active magazines" ON public.magazines;

CREATE POLICY "Anyone can read active magazines"
ON public.magazines FOR SELECT
USING (is_active = true OR has_role(auth.uid(), 'admin'::app_role));