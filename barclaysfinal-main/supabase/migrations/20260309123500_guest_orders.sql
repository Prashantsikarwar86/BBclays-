-- Guest checkout tables
CREATE TABLE IF NOT EXISTS public.guest_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  total_amount NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.guest_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.guest_orders(id) ON DELETE CASCADE,
  product_id UUID,
  product_name TEXT NOT NULL,
  product_price NUMERIC(10,2) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  image_url TEXT
);

ALTER TABLE public.guest_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guest_order_items ENABLE ROW LEVEL SECURITY;

-- Allow anonymous inserts for guest checkout
CREATE POLICY "Anyone can create guest orders"
ON public.guest_orders
FOR INSERT
TO public
WITH CHECK (true);

CREATE POLICY "Anyone can create guest order items"
ON public.guest_order_items
FOR INSERT
TO public
WITH CHECK (true);

-- Optional: restrict reads; no SELECT policies added intentionally.
-- Client uses client-generated UUID and does not need to read rows post-insert.

