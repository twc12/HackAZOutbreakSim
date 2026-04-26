
-- Reports table for outbreak simulation
CREATE TABLE public.reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  disease TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low','medium','high')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX reports_created_at_idx ON public.reports (created_at DESC);
CREATE INDEX reports_geo_idx ON public.reports (lat, lng);

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- Public simulation: anyone can read and insert mock reports
CREATE POLICY "Reports are publicly readable"
  ON public.reports FOR SELECT
  USING (true);

CREATE POLICY "Anyone can insert mock reports"
  ON public.reports FOR INSERT
  WITH CHECK (true);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;
ALTER TABLE public.reports REPLICA IDENTITY FULL;
