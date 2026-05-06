
-- Remove overly permissive public policies from employees table
DROP POLICY IF EXISTS "Allow public read employees" ON public.employees;
DROP POLICY IF EXISTS "Allow public insert employees" ON public.employees;
DROP POLICY IF EXISTS "Allow public update employees" ON public.employees;

-- Only allow access via service role (edge functions)
-- Admin read policy for admin dashboard if needed
CREATE POLICY "Admins can read employees"
ON public.employees
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));
