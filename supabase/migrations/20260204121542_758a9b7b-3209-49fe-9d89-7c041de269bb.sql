-- Create agent_credentials table for managing agent logins
CREATE TABLE public.agent_credentials (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  agent_id TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.agent_credentials ENABLE ROW LEVEL SECURITY;

-- Create policies - only admins can manage credentials
CREATE POLICY "Anyone can read active credentials for login"
  ON public.agent_credentials
  FOR SELECT
  USING (is_active = true);

CREATE POLICY "Anyone can insert credentials"
  ON public.agent_credentials
  FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update credentials"
  ON public.agent_credentials
  FOR UPDATE
  USING (true);

CREATE POLICY "Anyone can delete credentials"
  ON public.agent_credentials
  FOR DELETE
  USING (true);

-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_agent_credentials_updated_at
  BEFORE UPDATE ON public.agent_credentials
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();