-- =========================================================
-- Fix Row Level Security (RLS) on orders, order_items, cart_items
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard/project/euvkqvckiatxuzjxhfsz/sql
-- =========================================================

-- 1. Ensure orders columns are properly typed & nullable for SSO / Guest users
ALTER TABLE public.orders ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_id TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS state TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS pin_code TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS phone TEXT;

-- 2. Drop existing restrictive policies on orders and order_items
DROP POLICY IF EXISTS "Users can create orders" ON public.orders;
DROP POLICY IF EXISTS "Users can view own orders" ON public.orders;
DROP POLICY IF EXISTS "Admins can update orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public insert orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public select orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public update orders" ON public.orders;

DROP POLICY IF EXISTS "Users can insert order items" ON public.order_items;
DROP POLICY IF EXISTS "Users can view own order items" ON public.order_items;
DROP POLICY IF EXISTS "Allow public insert order_items" ON public.order_items;
DROP POLICY IF EXISTS "Allow public select order_items" ON public.order_items;

-- 3. Create permissive RLS policies for orders
CREATE POLICY "Allow public insert orders" ON public.orders
FOR INSERT TO public
WITH CHECK (true);

CREATE POLICY "Allow public select orders" ON public.orders
FOR SELECT TO public
USING (true);

CREATE POLICY "Allow public update orders" ON public.orders
FOR UPDATE TO public
USING (true);

-- 4. Create permissive RLS policies for order_items
CREATE POLICY "Allow public insert order_items" ON public.order_items
FOR INSERT TO public
WITH CHECK (true);

CREATE POLICY "Allow public select order_items" ON public.order_items
FOR SELECT TO public
USING (true);

-- 5. Fix cart_items & wishlist_items policies
DROP POLICY IF EXISTS "Users can add to cart" ON public.cart_items;
DROP POLICY IF EXISTS "Users can view own cart" ON public.cart_items;
DROP POLICY IF EXISTS "Users can update own cart" ON public.cart_items;
DROP POLICY IF EXISTS "Users can delete from cart" ON public.cart_items;
DROP POLICY IF EXISTS "Allow all cart operations" ON public.cart_items;

CREATE POLICY "Allow all cart operations" ON public.cart_items
FOR ALL TO public
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Users can add to wishlist" ON public.wishlist_items;
DROP POLICY IF EXISTS "Users can view own wishlist" ON public.wishlist_items;
DROP POLICY IF EXISTS "Users can delete from wishlist" ON public.wishlist_items;
DROP POLICY IF EXISTS "Allow all wishlist operations" ON public.wishlist_items;

CREATE POLICY "Allow all wishlist operations" ON public.wishlist_items
FOR ALL TO public
USING (true)
WITH CHECK (true);

-- 6. Ensure guest_orders and guest_order_items exist and have open access
CREATE TABLE IF NOT EXISTS public.guest_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  total_amount NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.guest_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.guest_orders(id) ON DELETE CASCADE,
  product_id UUID,
  product_name TEXT NOT NULL,
  product_price NUMERIC(10,2) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1
);

ALTER TABLE public.guest_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guest_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all guest_orders" ON public.guest_orders;
CREATE POLICY "Allow all guest_orders" ON public.guest_orders FOR ALL TO public USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all guest_order_items" ON public.guest_order_items;
CREATE POLICY "Allow all guest_order_items" ON public.guest_order_items FOR ALL TO public USING (true) WITH CHECK (true);
