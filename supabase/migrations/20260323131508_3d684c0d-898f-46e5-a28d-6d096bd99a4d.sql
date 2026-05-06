
-- Table to store magazine metadata
CREATE TABLE public.magazines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT 'Magazine',
  description text,
  file_url text NOT NULL,
  cover_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.magazines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read active magazines"
  ON public.magazines FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admins can manage magazines"
  ON public.magazines FOR ALL
  USING (true)
  WITH CHECK (true);

CREATE TRIGGER update_magazines_updated_at
  BEFORE UPDATE ON public.magazines
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO storage.buckets (id, name, public) VALUES ('magazines', 'magazines', true);

CREATE POLICY "Public read magazines" ON storage.objects FOR SELECT USING (bucket_id = 'magazines');
CREATE POLICY "Allow uploads to magazines" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'magazines');
CREATE POLICY "Allow deletes from magazines" ON storage.objects FOR DELETE USING (bucket_id = 'magazines');
CREATE POLICY "Allow updates to magazines" ON storage.objects FOR UPDATE USING (bucket_id = 'magazines');
