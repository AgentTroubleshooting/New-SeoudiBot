
-- Drop the overly permissive ALL policy on magazines
DROP POLICY IF EXISTS "Admins can manage magazines" ON public.magazines;

-- Create proper admin-only policies
CREATE POLICY "Admins can insert magazines" ON public.magazines
FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update magazines" ON public.magazines
FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete magazines" ON public.magazines
FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
