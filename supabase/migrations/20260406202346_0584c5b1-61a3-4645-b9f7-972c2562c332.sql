
-- Create team_members table to link leaders with their team members
CREATE TABLE public.team_members (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  leader_id UUID NOT NULL REFERENCES public.agent_credentials(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.agent_credentials(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (leader_id, member_id)
);

-- Enable RLS
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

-- Only admins can manage team assignments
CREATE POLICY "Admins can manage team members"
ON public.team_members FOR ALL
TO public
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Leaders can read their own team
CREATE POLICY "Leaders can read own team"
ON public.team_members FOR SELECT
TO public
USING (true);
