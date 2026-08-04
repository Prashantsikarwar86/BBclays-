-- Function to upsert a product. If description matches, increment stock.
CREATE OR REPLACE FUNCTION public.upsert_product_by_desc(
  p_name TEXT,
  p_brand TEXT,
  p_model TEXT,
  p_ram TEXT,
  p_rom TEXT,
  p_category_id UUID,
  p_description TEXT,
  p_price NUMERIC,
  p_original_price NUMERIC,
  p_discount_percent NUMERIC,
  p_stock INTEGER,
  p_image_url TEXT,
  p_rating NUMERIC,
  p_reviews_count INTEGER
)
RETURNS VOID AS $$
DECLARE
  existing_id UUID;
  existing_stock INTEGER;
BEGIN
  -- Look for an existing product with the same description (and not empty)
  -- Or same name and brand if description is empty/null
  IF p_description IS NOT NULL AND p_description <> '' THEN
    SELECT id, stock INTO existing_id, existing_stock 
    FROM public.products 
    WHERE description = p_description 
    LIMIT 1;
  ELSE
    SELECT id, stock INTO existing_id, existing_stock 
    FROM public.products 
    WHERE name = p_name AND brand = p_brand 
    LIMIT 1;
  END IF;

  IF existing_id IS NOT NULL THEN
    -- Update existing product: add stock and update price details
    UPDATE public.products 
    SET stock = stock + p_stock,
        price = p_price,
        original_price = p_original_price,
        discount_percent = p_discount_percent,
        updated_at = now()
    WHERE id = existing_id;
  ELSE
    -- Insert new product
    INSERT INTO public.products (
      name, brand, model, ram, rom, category_id, description, 
      price, original_price, discount_percent, stock, image_url, rating, reviews_count
    ) VALUES (
      p_name, p_brand, p_model, p_ram, p_rom, p_category_id, p_description, 
      p_price, p_original_price, p_discount_percent, p_stock, p_image_url, p_rating, p_reviews_count
    );
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
