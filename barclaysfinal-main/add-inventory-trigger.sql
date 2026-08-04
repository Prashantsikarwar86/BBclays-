-- Function to deduct stock when an order is placed
CREATE OR REPLACE FUNCTION public.deduct_stock_on_order()
RETURNS TRIGGER AS $$
DECLARE
  current_stock INTEGER;
BEGIN
  -- Lock the product row and get the current stock to prevent race conditions
  SELECT stock INTO current_stock 
  FROM public.products 
  WHERE id = NEW.product_id 
  FOR UPDATE;

  -- Check if the product exists
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product with ID % not found', NEW.product_id;
  END IF;

  -- Check if we have enough stock
  IF current_stock < NEW.quantity THEN
    RAISE EXCEPTION 'Not enough stock for product "%" (Requested: %, Available: %)', NEW.product_name, NEW.quantity, current_stock;
  END IF;

  -- Deduct the stock
  UPDATE public.products 
  SET stock = stock - NEW.quantity,
      updated_at = now()
  WHERE id = NEW.product_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create the trigger on the order_items table
DROP TRIGGER IF EXISTS after_order_item_insert ON public.order_items;

CREATE TRIGGER after_order_item_insert
  AFTER INSERT ON public.order_items
  FOR EACH ROW
  EXECUTE FUNCTION public.deduct_stock_on_order();
