import { useMemo } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DISEASE_COLORS, SEVERITY_LABEL } from "@/lib/diseases";
import type { RiskResult } from "@/lib/risk";

interface BreakdownPanelProps {
  result: RiskResult;
  radiusMi: number;
}

const SEV_COLOR: Record<"low" | "medium" | "high", string> = {
  low: "hsl(var(--risk-low))",
  medium: "hsl(var(--risk-moderate))",
  high: "hsl(var(--risk-high))",
};

export function BreakdownPanel({ result, radiusMi }: BreakdownPanelProps) {
  const chartData = useMemo(
    () =>
      result.diseaseStats.map((d) => ({
        name: d.disease,
        contribution: Number(d.contributionPct.toFixed(1)),
        count: d.count,
        avgDistance: d.avgDistanceMi,
      })),
    [result.diseaseStats],
  );

  const total = result.severityCounts.low + result.severityCounts.medium + result.severityCounts.high;

  return (
    <Card className="shadow-card">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Disease breakdown</CardTitle>
          <Badge variant="secondary" className="font-normal">
            {result.totalNearby} report{result.totalNearby === 1 ? "" : "s"} within {radiusMi} mi
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {result.diseaseStats.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reports within radius. Click the map to add some.</p>
        ) : (
          <>
            {/* Per-disease table */}
            <div className="space-y-2">
              {result.diseaseStats.map((d) => (
                <div key={d.disease} className="flex items-center gap-3 text-sm">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: DISEASE_COLORS[d.disease] }}
                  />
                  <span className="flex-1 truncate font-medium">{d.disease}</span>
                  <span className="text-muted-foreground tabular-nums w-10 text-right">{d.count}×</span>
                  <span className="text-muted-foreground tabular-nums w-16 text-right">
                    {d.avgDistanceMi.toFixed(1)} mi
                  </span>
                  <span className="font-semibold tabular-nums w-12 text-right">
                    {d.contributionPct.toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>

            {/* Contribution chart */}
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 4 }}>
                  <XAxis type="number" hide domain={[0, 100]} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--muted))" }}
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                    formatter={(v: number) => [`${v}%`, "Risk contribution"]}
                  />
                  <Bar dataKey="contribution" radius={[4, 4, 4, 4]}>
                    {chartData.map((d) => (
                      <Cell key={d.name} fill={DISEASE_COLORS[d.name as keyof typeof DISEASE_COLORS]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Severity stacked bar */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>Severity mix</span>
                <span>{total} total</span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                {(["low", "medium", "high"] as const).map((s) =>
                  result.severityCounts[s] > 0 ? (
                    <div
                      key={s}
                      style={{
                        width: `${(result.severityCounts[s] / total) * 100}%`,
                        backgroundColor: SEV_COLOR[s],
                      }}
                      title={`${SEVERITY_LABEL[s]}: ${result.severityCounts[s]}`}
                    />
                  ) : null,
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {(["low", "medium", "high"] as const).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: SEV_COLOR[s] }} />
                    {SEVERITY_LABEL[s]} · {result.severityCounts[s]}
                  </span>
                ))}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
