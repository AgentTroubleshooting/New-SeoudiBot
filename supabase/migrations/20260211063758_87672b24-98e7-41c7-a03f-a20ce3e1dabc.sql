
-- FAQ Categories table for managing chat sidebar quick questions
CREATE TABLE public.faq_categories (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  category_key text NOT NULL UNIQUE,
  label text NOT NULL,
  icon text NOT NULL DEFAULT '📌',
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.faq_categories ENABLE ROW LEVEL SECURITY;

-- Everyone can read active categories
CREATE POLICY "Anyone can read active FAQ categories"
ON public.faq_categories FOR SELECT
USING (is_active = true);

-- Admins can manage all
CREATE POLICY "Admins can manage FAQ categories"
ON public.faq_categories FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Trigger for updated_at
CREATE TRIGGER update_faq_categories_updated_at
BEFORE UPDATE ON public.faq_categories
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
