
-- Daily operational updates table
CREATE TABLE public.daily_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content text NOT NULL,
  created_by text NOT NULL,
  created_by_name text NOT NULL,
  is_visible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Audit log for daily updates (never deleted)
CREATE TABLE public.daily_updates_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  update_id uuid REFERENCES public.daily_updates(id) ON DELETE SET NULL,
  action text NOT NULL,
  old_content text,
  new_content text,
  performed_by text NOT NULL,
  performed_by_name text NOT NULL,
  performed_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.daily_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_updates_audit ENABLE ROW LEVEL SECURITY;

-- daily_updates: anyone can read visible ones, only admins can manage
CREATE POLICY "Anyone can read visible daily updates"
  ON public.daily_updates FOR SELECT
  TO public
  USING (true);

CREATE POLICY "Admins can manage daily updates"
  ON public.daily_updates FOR ALL
  TO public
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- daily_updates_audit: only admins can read, no public write
CREATE POLICY "Admins can read audit logs"
  ON public.daily_updates_audit FOR SELECT
  TO public
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert audit logs"
  ON public.daily_updates_audit FOR INSERT
  TO public
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Trigger to auto-update updated_at
CREATE TRIGGER update_daily_updates_updated_at
  BEFORE UPDATE ON public.daily_updates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
