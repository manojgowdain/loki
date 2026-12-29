-- Run this in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/iwwbtxqsifarbqbcsgma/sql
-- Safe to re-run: uses IF NOT EXISTS / DROP POLICY IF EXISTS.

-- 1. Table: short_links
CREATE TABLE IF NOT EXISTS public.short_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    destination_url TEXT NOT NULL,
    platform TEXT DEFAULT 'custom',
    description TEXT,
    status TEXT DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Table: visitor_events (IP + GPS coordinates and device info)
CREATE TABLE IF NOT EXISTS public.visitor_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    link_id UUID REFERENCES public.short_links(id) ON DELETE CASCADE,
    slug TEXT NOT NULL,
    visitor_session_id TEXT,
    ip_address TEXT,
    country TEXT,
    country_code TEXT,
    state TEXT,
    city TEXT,
    postal_code TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    timezone TEXT,
    isp TEXT,
    asn TEXT,
    gps_latitude DOUBLE PRECISION,
    gps_longitude DOUBLE PRECISION,
    gps_accuracy DOUBLE PRECISION,
    gps_consent BOOLEAN DEFAULT FALSE,
    location_permission TEXT,
    device_type TEXT,
    browser TEXT,
    operating_system TEXT,
    user_agent TEXT,
    referrer TEXT,
    client_meta JSONB,
    visited_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure client_meta exists on pre-existing installs
ALTER TABLE public.visitor_events ADD COLUMN IF NOT EXISTS client_meta JSONB;

-- 3. Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_short_links_slug ON public.short_links(slug);
CREATE INDEX IF NOT EXISTS idx_visitor_events_link_id ON public.visitor_events(link_id);
CREATE INDEX IF NOT EXISTS idx_visitor_events_slug ON public.visitor_events(slug);
CREATE INDEX IF NOT EXISTS idx_visitor_events_visited_at ON public.visitor_events(visited_at);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.short_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_events ENABLE ROW LEVEL SECURITY;

-- 5. Policies to allow read & write with public anon key
DROP POLICY IF EXISTS "Allow public read short_links" ON public.short_links;
CREATE POLICY "Allow public read short_links" ON public.short_links FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert short_links" ON public.short_links;
CREATE POLICY "Allow public insert short_links" ON public.short_links FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete short_links" ON public.short_links;
CREATE POLICY "Allow public delete short_links" ON public.short_links FOR DELETE USING (true);

DROP POLICY IF EXISTS "Allow public insert visitor_events" ON public.visitor_events;
CREATE POLICY "Allow public insert visitor_events" ON public.visitor_events FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public select visitor_events" ON public.visitor_events;
CREATE POLICY "Allow public select visitor_events" ON public.visitor_events FOR SELECT USING (true);
