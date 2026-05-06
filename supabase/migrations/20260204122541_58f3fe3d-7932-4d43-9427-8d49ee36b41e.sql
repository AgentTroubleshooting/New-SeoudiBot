-- Add role column to agent_credentials table
ALTER TABLE public.agent_credentials 
ADD COLUMN role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('admin', 'employee'));

-- Add email column for login (optional, can use username instead)
ALTER TABLE public.agent_credentials 
ADD COLUMN email TEXT UNIQUE;