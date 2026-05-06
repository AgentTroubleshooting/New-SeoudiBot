-- Create AI usage tracking table
CREATE TABLE public.ai_usage_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID REFERENCES public.employees(id),
  employee_name TEXT,
  function_name TEXT NOT NULL,
  tokens_used INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

-- Allow public insert and read
CREATE POLICY "Allow public insert ai_usage_logs" 
ON public.ai_usage_logs 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Allow public read ai_usage_logs" 
ON public.ai_usage_logs 
FOR SELECT 
USING (true);

-- Create index for faster queries
CREATE INDEX idx_ai_usage_logs_employee ON public.ai_usage_logs(employee_id);
CREATE INDEX idx_ai_usage_logs_created_at ON public.ai_usage_logs(created_at);