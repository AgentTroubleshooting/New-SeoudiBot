-- Tighten INSERT policy to avoid permissive always-true check
DROP POLICY IF EXISTS "Anyone can insert feedback" ON public.chat_feedback;

CREATE POLICY "Anyone can insert feedback"
ON public.chat_feedback
FOR INSERT
WITH CHECK (
  question IS NOT NULL AND length(trim(question)) > 0 AND
  answer IS NOT NULL AND length(trim(answer)) > 0
);