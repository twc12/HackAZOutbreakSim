import { Disease, DISEASES, Severity, SEVERITY_WEIGHT } from "./diseases";

export interface Report {
  id: string;
  lat: number;
  lng: number;
  disease: Disease;
  severity: Severity;
  created_at: string;
}

export interface ReportContribution {
  report: Report;
  distanceMi: number;
  weight: number;
  contributionPct: number;
}

export interface DiseaseStat {
  disease: Disease;
  count: number;
  avgDistanceMi: number;
  contributionPct: number;
}

export interface RiskResult {
  score: number; // 0–100
  band: "Low" | "Moderate" | "Elevated" | "High";
  contributions: ReportContribution[];
  diseaseStats: DiseaseStat[];
  severityCounts: { low: number; medium: number; high: number };
  totalNearby: number;
}

/** Haversine distance in miles. */
export function distanceMiles(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** Recency: half-life of 7 days. */
function recencyWeight(createdAt: string): number {
  const ageDays = (Date.now() - new Date(createdAt).getTime()) / 86_400_000;
  return Math.pow(0.5, Math.max(0, ageDays) / 7);
}

/** Inverse-distance falloff with a softening floor to avoid singularities. */
function distanceWeight(d: number): number {
  // 1 / (d + 0.5)^1.5 — close reports dominate but not infinitely.
  return 1 / Math.pow(d + 0.5, 1.5);
}

export function bandFor(score: number): RiskResult["band"] {
  if (score < 25) return "Low";
  if (score < 50) return "Moderate";
  if (score < 75) return "Elevated";
  return "High";
}

export function computeRisk(
  user: { lat: number; lng: number },
  reports: Report[],
  radiusMi: number,
): RiskResult {
  const nearby: ReportContribution[] = [];
  for (const r of reports) {
    const d = distanceMiles(user, r);
    if (d > radiusMi) continue;
    const w =
      distanceWeight(d) *
      SEVERITY_WEIGHT[r.severity] *
      recencyWeight(r.created_at);
    nearby.push({ report: r, distanceMi: d, weight: w, contributionPct: 0 });
  }

  const totalWeight = nearby.reduce((s, c) => s + c.weight, 0);
  for (const c of nearby) {
    c.contributionPct = totalWeight > 0 ? (c.weight / totalWeight) * 100 : 0;
  }

  // Saturating curve: 1 - exp(-k * totalWeight). k tuned so a few close
  // high-severity reports push toward the top of the scale.
  const k = 0.18;
  const score = Math.round((1 - Math.exp(-k * totalWeight)) * 100);

  const diseaseStats: DiseaseStat[] = DISEASES.map((disease) => {
    const items = nearby.filter((c) => c.report.disease === disease);
    const count = items.length;
    const avgDistanceMi =
      count === 0 ? 0 : items.reduce((s, c) => s + c.distanceMi, 0) / count;
    const contributionPct = items.reduce((s, c) => s + c.contributionPct, 0);
    return { disease, count, avgDistanceMi, contributionPct };
  })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.contributionPct - a.contributionPct);

  const severityCounts = { low: 0, medium: 0, high: 0 };
  for (const c of nearby) severityCounts[c.report.severity]++;

  return {
    score,
    band: bandFor(score),
    contributions: nearby.sort((a, b) => b.weight - a.weight),
    diseaseStats,
    severityCounts,
    totalNearby: nearby.length,
  };
}

/** Fallback explanation when AI is unavailable. */
export function localExplanation(result: RiskResult, radiusMi: number): string {
  if (result.totalNearby === 0) {
    return `No reports within ${radiusMi} miles — risk is minimal.`;
  }
  const top = result.diseaseStats[0];
  const highSev = result.severityCounts.high;
  const sevPart =
    highSev > 0 ? ` including ${highSev} high-severity case${highSev === 1 ? "" : "s"}` : "";
  return `${result.band} risk driven by ${top.count} nearby ${top.disease} report${
    top.count === 1 ? "" : "s"
  } (avg ${top.avgDistanceMi.toFixed(1)} mi away)${sevPart}.`;
}
