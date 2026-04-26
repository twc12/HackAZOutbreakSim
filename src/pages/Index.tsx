import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Loader2, MapPin, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { OutbreakMap } from "@/components/OutbreakMap";
import { RiskGauge } from "@/components/RiskGauge";
import { BreakdownPanel } from "@/components/BreakdownPanel";
import { Card, CardContent } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { computeRisk, localExplanation, type Report } from "@/lib/risk";
import { DISEASE_COLORS, DISEASES, type Disease, type Severity } from "@/lib/diseases";

const PHOENIX = { lat: 33.4484, lng: -112.074 };

export default function Index() {
  const { toast } = useToast();
  const [reports, setReports] = useState<Report[]>([]);
  const [user, setUser] = useState<{ lat: number; lng: number }>(PHOENIX);
  const [radiusMi, setRadiusMi] = useState(10);
  const [explanation, setExplanation] = useState<string>("Analyzing nearby reports…");
  const [aiLoading, setAiLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  // Initial load + realtime subscription
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data, error } = await supabase
        .from("reports")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) {
        toast({ title: "Couldn't load reports", description: error.message, variant: "destructive" });
        return;
      }
      if (mounted && data) setReports(data as Report[]);
      setLastUpdated(new Date());
    })();

    const channel = supabase
      .channel("reports-stream")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "reports" },
        (payload) => {
          setReports((prev) => [payload.new as Report, ...prev]);
          setLastUpdated(new Date());
        },
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [toast]);

  // Try geolocation once on mount
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const lat = p.coords.latitude;
        const lng = p.coords.longitude;
        // Only adopt if it's roughly inside Arizona, otherwise keep Phoenix default.
        if (lat >= 31 && lat <= 37.5 && lng >= -115.5 && lng <= -108.5) {
          setUser({ lat, lng });
        }
      },
      () => undefined,
      { enableHighAccuracy: false, timeout: 5000 },
    );
  }, []);

  const result = useMemo(() => computeRisk(user, reports, radiusMi), [user, reports, radiusMi]);

  // Debounced AI analysis. Cache by inputs to avoid spamming.
  const lastKeyRef = useRef<string>("");
  useEffect(() => {
    const key = `${result.score}|${result.totalNearby}|${radiusMi}|${result.diseaseStats
      .map((d) => `${d.disease}:${d.count}`)
      .join(",")}`;
    if (key === lastKeyRef.current) return;
    lastKeyRef.current = key;

    const handle = setTimeout(async () => {
      // Always show a fast local fallback first.
      const fallback = localExplanation(result, radiusMi);
      setExplanation(fallback);

      if (result.totalNearby === 0) return;

      setAiLoading(true);
      try {
        const { data, error } = await supabase.functions.invoke("analyze-risk", {
          body: {
            score: result.score,
            band: result.band,
            radiusMi,
            totalNearby: result.totalNearby,
            diseases: result.diseaseStats.map((d) => ({
              disease: d.disease,
              count: d.count,
              avgDistanceMi: Number(d.avgDistanceMi.toFixed(2)),
              contributionPct: Number(d.contributionPct.toFixed(1)),
            })),
            severityCounts: result.severityCounts,
          },
        });
        if (error) throw error;
        if (data?.explanation) setExplanation(data.explanation);
        else if (data?.error) {
          // Keep fallback; surface a soft toast for rate/credit issues.
          toast({ title: "AI analysis unavailable", description: data.error });
        }
      } catch (e) {
        // Silent — fallback already shown.
        console.warn("analyze-risk error", e);
      } finally {
        setAiLoading(false);
      }
    }, 1200);
    return () => clearTimeout(handle);
  }, [result, radiusMi, toast]);

  const addReport = useCallback(
    async (input: { lat: number; lng: number; disease: Disease; severity: Severity }) => {
      const { error } = await supabase.from("reports").insert(input);
      if (error) {
        toast({ title: "Couldn't add report", description: error.message, variant: "destructive" });
        return;
      }
      toast({ title: "Report added", description: `${input.disease} · ${input.severity} severity` });
    },
    [toast],
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card/70 backdrop-blur supports-[backdrop-filter]:bg-card/60 sticky top-0 z-30">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-elegant">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight">Arizona Outbreak Risk Simulator</h1>
              <p className="text-xs text-muted-foreground">
                Interactive public-health style dashboard · simulation only
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-risk-low animate-pulse" />
              Live · {reports.length} reports
            </span>
            <span className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">
              Updated {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
        </div>
      </header>

      <main className="container mx-auto p-4 lg:p-6">
        <div className="grid gap-4 lg:grid-cols-5 lg:gap-6">
          {/* Map */}
          <div className="lg:col-span-3">
            <div className="h-[55vh] min-h-[420px] lg:h-[calc(100vh-7rem)]">
              <OutbreakMap
                reports={reports}
                user={user}
                onUserMove={setUser}
                onAddReport={addReport}
                radiusMi={radiusMi}
              />
            </div>
          </div>

          {/* Side panel */}
          <div className="lg:col-span-2 space-y-4">
            {/* Risk meter */}
            <Card className="shadow-card animate-fade-up">
              <CardContent className="pt-6">
                <RiskGauge score={result.score} />
                <div className="mt-4 flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm leading-relaxed">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div className="flex-1">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      AI analysis
                      {aiLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                    </div>
                    <div className="mt-0.5 text-foreground">{explanation}</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Controls */}
            <Card className="shadow-card">
              <CardContent className="pt-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <MapPin className="h-4 w-4 text-primary" />
                    Risk radius
                  </div>
                  <Badge variant="secondary" className="font-mono">
                    {radiusMi} mi
                  </Badge>
                </div>
                <Slider
                  min={1}
                  max={25}
                  step={1}
                  value={[radiusMi]}
                  onValueChange={([v]) => setRadiusMi(v)}
                />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Position: {user.lat.toFixed(3)}, {user.lng.toFixed(3)}</span>
                  <span>{result.totalNearby} in range</span>
                </div>
              </CardContent>
            </Card>

            {/* Breakdown */}
            <BreakdownPanel result={result} radiusMi={radiusMi} />

            {/* Legend */}
            <Card className="shadow-card">
              <CardContent className="pt-5">
                <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground mb-2">
                  Disease legend
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
                  {DISEASES.map((d) => (
                    <span key={d} className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: DISEASE_COLORS[d] }} />
                      {d}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Mock data for educational simulation only — not real outbreak surveillance.
        </p>
      </main>
    </div>
  );
}
