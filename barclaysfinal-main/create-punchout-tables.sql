-- ================================================
-- PUNCHOUT SESSIONS
-- Tracks active PunchOut sessions originating from Coupa or other ERPs
-- Added: 2026-08-04
-- ================================================

CREATE TABLE IF NOT EXISTS public.punchout_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_cookie TEXT NOT NULL,
    browser_form_post_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active', -- 'active' or 'completed'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE DEFAULT (timezone('utc'::text, now()) + interval '1 day') NOT NULL
);

-- Enable RLS
ALTER TABLE public.punchout_sessions ENABLE ROW LEVEL SECURITY;

-- Allow anonymous access for the backend API and frontend session read
CREATE POLICY "Allow anonymous read access to punchout sessions" ON public.punchout_sessions
    FOR SELECT TO public USING (true);

CREATE POLICY "Allow anonymous insert to punchout sessions" ON public.punchout_sessions
    FOR INSERT TO public WITH CHECK (true);

CREATE POLICY "Allow anonymous update to punchout sessions" ON public.punchout_sessions
    FOR UPDATE TO public USING (true);
