-- Add DELETE policy for test_attempts table
CREATE POLICY "Allow delete on test_attempts"
ON public.test_attempts
FOR DELETE
USING (true);