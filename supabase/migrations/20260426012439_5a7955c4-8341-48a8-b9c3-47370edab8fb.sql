
DROP POLICY "Anyone can insert mock reports" ON public.reports;

CREATE POLICY "Anyone can insert valid mock reports"
  ON public.reports FOR INSERT
  WITH CHECK (
    lat BETWEEN 31.0 AND 37.5
    AND lng BETWEEN -115.5 AND -108.5
    AND disease IN ('Flu','COVID-19','RSV','Norovirus','Food Poisoning','Unknown Respiratory Illness')
    AND severity IN ('low','medium','high')
  );
