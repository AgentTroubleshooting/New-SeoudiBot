-- Create chat_feedback table for storing negative feedback reports
CREATE TABLE public.chat_feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID,
  message_id UUID,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  user_note TEXT,
  employee_id UUID,
  employee_name TEXT,
  employee_code TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.chat_feedback ENABLE ROW LEVEL SECURITY;

-- Anyone can insert feedback
CREATE POLICY "Anyone can insert feedback"
ON public.chat_feedback
FOR INSERT
WITH CHECK (true);

-- Only admins can view feedback
CREATE POLICY "Admins can view all feedback"
ON public.chat_feedback
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

-- Only admins can delete feedback
CREATE POLICY "Admins can delete feedback"
ON public.chat_feedback
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));