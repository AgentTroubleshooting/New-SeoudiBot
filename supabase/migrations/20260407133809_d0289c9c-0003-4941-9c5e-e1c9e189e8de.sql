-- Allow each user to read their own record from agent_credentials
CREATE POLICY "Users can read own credentials"
  ON public.agent_credentials
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- Allow each user to read their own team membership
CREATE POLICY "Users can read own team membership"
  ON public.team_members
  FOR SELECT
  TO authenticated
  USING (member_id = auth.uid());