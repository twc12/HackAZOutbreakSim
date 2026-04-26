import { useEffect, useState } from "react";
import { bandFor } from "@/lib/risk";

interface RiskGaugeProps {
  score: number;
}

const BAND_COLOR_VAR: Record<ReturnType<typeof bandFor>, string> = {
  Low: "--risk-low",
  Moderate: "--risk-moderate",
  Elevated: "--risk-elevated",
  High: "--risk-high",
};

/** Half-circle SVG speedometer. Needle smoothly sweeps to new score. */
export function RiskGauge({ score }: RiskGaugeProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const band = bandFor(clamped);

  // Animate displayed number toward target.
  const [display, setDisplay] = useState(clamped);
  useEffect(() => {
    let raf = 0;
    const start = display;
    const t0 = performance.now();
    const dur = 800;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(start + (clamped - start) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clamped]);

  // Geometry: half circle from -90deg (left) to +90deg (right).
  // 0 -> -90, 100 -> +90.
  const angle = -90 + (clamped / 100) * 180;

  // Arc segments (path "d" string for an arc from a1 to a2 deg, radius r, center (cx,cy)).
  const cx = 100;
  const cy = 90;
  const r = 70;
  const polar = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const arcPath = (startDeg: number, endDeg: number) => {
    // SVG: 180 = left, 270 = top, 0 = right when measuring clockwise from +x.
    // Map gauge angle (-90 left .. 90 right relative to top) to SVG by adding 180.
    const a1 = startDeg + 180;
    const a2 = endDeg + 180;
    const p1 = polar(a1);
    const p2 = polar(a2);
    const large = Math.abs(a2 - a1) > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${large} 1 ${p2.x} ${p2.y}`;
  };

  // Convert score range to gauge angles (left=-90, right=90 in our local coord).
  // For arc rendering above we treat gauge angles relative to top: -90 (left), 0 (top), 90 (right)
  const a = (s: number) => -90 + (s / 100) * 180;

  return (
    <div className="flex flex-col items-center select-none">
      <svg viewBox="0 0 200 110" className="w-full max-w-[320px]">
        {/* Color zones */}
        <path d={arcPath(a(0), a(25))} stroke="hsl(var(--risk-low))" strokeWidth="14" fill="none" strokeLinecap="round" />
        <path d={arcPath(a(25), a(50))} stroke="hsl(var(--risk-moderate))" strokeWidth="14" fill="none" />
        <path d={arcPath(a(50), a(75))} stroke="hsl(var(--risk-elevated))" strokeWidth="14" fill="none" />
        <path d={arcPath(a(75), a(100))} stroke="hsl(var(--risk-high))" strokeWidth="14" fill="none" strokeLinecap="round" />

        {/* Tick marks every 25 */}
        {[0, 25, 50, 75, 100].map((tick) => {
          const pInner = polar(a(tick) + 180);
          const r2 = r - 10;
          const pOuter = {
            x: cx + r2 * Math.cos(((a(tick) + 180) * Math.PI) / 180),
            y: cy + r2 * Math.sin(((a(tick) + 180) * Math.PI) / 180),
          };
          const labelR = r + 10;
          const lp = {
            x: cx + labelR * Math.cos(((a(tick) + 180) * Math.PI) / 180),
            y: cy + labelR * Math.sin(((a(tick) + 180) * Math.PI) / 180),
          };
          return (
            <g key={tick}>
              <line x1={pInner.x} y1={pInner.y} x2={pOuter.x} y2={pOuter.y} stroke="hsl(var(--card))" strokeWidth="2" />
              <text
                x={lp.x}
                y={lp.y + 3}
                textAnchor="middle"
                fontSize="7"
                fill="hsl(var(--muted-foreground))"
                fontWeight="500"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Needle */}
        <g
          className="needle-smooth"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <line x1="100" y1="90" x2="100" y2="28" stroke="hsl(var(--foreground))" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="100" cy="90" r="6" fill="hsl(var(--foreground))" />
          <circle cx="100" cy="90" r="2.5" fill="hsl(var(--card))" />
        </g>
      </svg>

      <div className="-mt-2 flex flex-col items-center">
        <div className="text-5xl font-bold tabular-nums leading-none" style={{ color: `hsl(var(${BAND_COLOR_VAR[band]}))` }}>
          {display}
        </div>
        <div
          className="mt-1 text-xs font-semibold uppercase tracking-widest"
          style={{ color: `hsl(var(${BAND_COLOR_VAR[band]}))` }}
        >
          {band} risk
        </div>
      </div>
    </div>
  );
}
