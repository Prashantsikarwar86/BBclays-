
-- Add model, ram, and rom columns to products table
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS model TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS ram TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS rom TEXT;
