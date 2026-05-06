-- Allow admins to delete test attempts
CREATE POLICY "Admins can delete test attempts"
ON public.test_attempts
FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));