export const DISEASES = [
  "Flu",
  "COVID-19",
  "RSV",
  "Norovirus",
  "Food Poisoning",
  "Unknown Respiratory Illness",
] as const;

export type Disease = (typeof DISEASES)[number];

export type Severity = "low" | "medium" | "high";

export const SEVERITIES: Severity[] = ["low", "medium", "high"];

// Hex colors per disease (used by Leaflet markers and Recharts which can't read CSS vars).
export const DISEASE_COLORS: Record<Disease, string> = {
  "Flu": "#0ea5e9",
  "COVID-19": "#ef4444",
  "RSV": "#a855f7",
  "Norovirus": "#22c55e",
  "Food Poisoning": "#f59e0b",
  "Unknown Respiratory Illness": "#64748b",
};

export const SEVERITY_WEIGHT: Record<Severity, number> = {
  low: 1,
  medium: 2.2,
  high: 4,
};

export const SEVERITY_LABEL: Record<Severity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};
