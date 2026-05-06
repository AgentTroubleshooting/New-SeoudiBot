
-- Table for extracted magazine product data
CREATE TABLE public.magazine_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  magazine_id uuid REFERENCES public.magazines(id) ON DELETE CASCADE NOT NULL,
  page_number integer,
  product_name text NOT NULL,
  description text,
  price_before_discount text,
  price_after_discount text,
  category text,
  additional_info text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Add extraction status to magazines
ALTER TABLE public.magazines ADD COLUMN IF NOT EXISTS extraction_status text DEFAULT 'pending';

-- RLS
ALTER TABLE public.magazine_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read magazine products" ON public.magazine_products
  FOR SELECT USING (true);

CREATE POLICY "Admins can manage magazine products" ON public.magazine_products
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
