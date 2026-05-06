
-- Add normalized search column
ALTER TABLE public.magazine_products ADD COLUMN IF NOT EXISTS search_text_normalized text;

-- Create function to normalize Arabic text and populate the column
CREATE OR REPLACE FUNCTION public.normalize_magazine_product_search()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  raw_text text;
BEGIN
  -- Concatenate all searchable fields
  raw_text := COALESCE(NEW.product_name, '') || ' ' || COALESCE(NEW.description, '') || ' ' || COALESCE(NEW.category, '') || ' ' || COALESCE(NEW.additional_info, '');
  
  -- Lowercase
  raw_text := lower(raw_text);
  
  -- Normalize Arabic characters
  raw_text := replace(raw_text, 'أ', 'ا');
  raw_text := replace(raw_text, 'إ', 'ا');
  raw_text := replace(raw_text, 'آ', 'ا');
  raw_text := replace(raw_text, 'ٱ', 'ا');
  raw_text := replace(raw_text, 'ء', '');
  raw_text := replace(raw_text, 'ة', 'ه');
  raw_text := replace(raw_text, 'ى', 'ي');
  raw_text := replace(raw_text, 'ؤ', 'و');
  raw_text := replace(raw_text, 'ئ', 'ي');
  
  -- Remove tashkeel
  raw_text := regexp_replace(raw_text, '[ًٌٍَُِّْـ]', '', 'g');
  
  -- Remove punctuation
  raw_text := regexp_replace(raw_text, '[()[\]{}|/\\,:;.!?؟،"''`~@#$%^&*+=<>_-]', ' ', 'g');
  
  -- Collapse whitespace
  raw_text := regexp_replace(raw_text, '\s+', ' ', 'g');
  raw_text := trim(raw_text);
  
  NEW.search_text_normalized := raw_text;
  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS trg_normalize_magazine_product ON public.magazine_products;
CREATE TRIGGER trg_normalize_magazine_product
  BEFORE INSERT OR UPDATE ON public.magazine_products
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_magazine_product_search();

-- Populate existing rows
UPDATE public.magazine_products SET search_text_normalized = search_text_normalized;
