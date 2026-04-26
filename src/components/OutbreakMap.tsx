import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DISEASE_COLORS, DISEASES, SEVERITIES, SEVERITY_LABEL, type Disease, type Severity } from "@/lib/diseases";
import { distanceMiles, type Report } from "@/lib/risk";
import { cn } from "@/lib/utils";

interface OutbreakMapProps {
  reports: Report[];
  user: { lat: number; lng: number };
  onUserMove: (pos: { lat: number; lng: number }) => void;
  onAddReport: (input: { lat: number; lng: number; disease: Disease; severity: Severity }) => Promise<void>;
  radiusMi: number;
}

const ARIZONA_CENTER: [number, number] = [34.2, -111.6];
const ARIZONA_BOUNDS: L.LatLngBoundsLiteral = [
  [31.0, -115.5],
  [37.5, -108.5],
];

// Build a colored circular divIcon for a report.
function makeReportIcon(disease: Disease, severity: Severity): L.DivIcon {
  const color = DISEASE_COLORS[disease];
  const size = severity === "high" ? 22 : severity === "medium" ? 18 : 14;
  const ring = severity === "high" ? `box-shadow: 0 0 0 3px ${color}40;` : "";
  const animClass = severity === "high" ? "report-marker-high" : "";
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="${animClass}" style="
      width:${size}px;height:${size}px;border-radius:9999px;
      background:${color};border:2px solid white;${ring}
    "></div>`,
  });
}

const userIcon = L.divIcon({
  className: "",
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  html: `<div style="
    width:28px;height:28px;border-radius:9999px;
    background:hsl(var(--primary));border:3px solid white;
    box-shadow:0 0 0 3px hsl(var(--primary) / 0.25), 0 4px 10px rgba(0,0,0,0.2);
    display:flex;align-items:center;justify-content:center;color:white;font-size:14px;font-weight:700;
  ">●</div>`,
});

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

interface NewReportDraft {
  lat: number;
  lng: number;
}

function MapClickHandler({ onClick }: { onClick: (latlng: L.LatLng) => void }) {
  useMapEvents({
    click(e) {
      onClick(e.latlng);
    },
  });
  return null;
}

function FlyTo({ pos }: { pos: { lat: number; lng: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (pos) map.flyTo([pos.lat, pos.lng], Math.max(map.getZoom(), 9), { duration: 0.8 });
  }, [pos, map]);
  return null;
}

export function OutbreakMap({ reports, user, onUserMove, onAddReport, radiusMi }: OutbreakMapProps) {
  const [draft, setDraft] = useState<NewReportDraft | null>(null);
  const [selectedDisease, setSelectedDisease] = useState<Disease>("Flu");
  const [selectedSeverity, setSelectedSeverity] = useState<Severity>("medium");
  const [submitting, setSubmitting] = useState(false);
  const [flyToUser, setFlyToUser] = useState<{ lat: number; lng: number } | null>(null);
  const draftMarkerRef = useRef<L.Marker | null>(null);

  const draftIcon = useMemo(
    () =>
      L.divIcon({
        className: "",
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        html: `<div style="
          width:22px;height:22px;border-radius:9999px;
          background:hsl(var(--foreground));border:2px dashed white;
          box-shadow:0 0 0 3px hsl(var(--foreground) / 0.2);
        "></div>`,
      }),
    [],
  );

  const handleSubmit = async () => {
    if (!draft) return;
    setSubmitting(true);
    try {
      await onAddReport({ lat: draft.lat, lng: draft.lng, disease: selectedDisease, severity: selectedSeverity });
      setDraft(null);
    } finally {
      setSubmitting(false);
    }
  };

  // Auto-open the draft popup when set
  useEffect(() => {
    if (draft && draftMarkerRef.current) {
      draftMarkerRef.current.openPopup();
    }
  }, [draft]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border bg-card shadow-card">
      <MapContainer
        center={ARIZONA_CENTER}
        zoom={7}
        minZoom={6}
        maxBounds={ARIZONA_BOUNDS}
        maxBoundsViscosity={0.7}
        scrollWheelZoom
        className="h-full w-full"
        style={{ background: "hsl(var(--muted))" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
        />

        <FlyTo pos={flyToUser} />
        <MapClickHandler onClick={(latlng) => setDraft({ lat: latlng.lat, lng: latlng.lng })} />

        {/* User position + radius */}
        <Circle
          center={[user.lat, user.lng]}
          radius={radiusMi * 1609.34}
          pathOptions={{
            color: "hsl(var(--primary))",
            weight: 1.5,
            fillColor: "hsl(var(--primary))",
            fillOpacity: 0.06,
          }}
        />
        <Marker
          position={[user.lat, user.lng]}
          icon={userIcon}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const m = e.target as L.Marker;
              const p = m.getLatLng();
              onUserMove({ lat: p.lat, lng: p.lng });
            },
          }}
        >
          <Popup>
            <div className="p-3 text-sm">
              <div className="font-semibold">Your position</div>
              <div className="text-muted-foreground">Drag the pin to move it.</div>
            </div>
          </Popup>
        </Marker>

        {/* Existing reports */}
        {reports.map((r) => {
          const d = distanceMiles(user, r);
          return (
            <Marker key={r.id} position={[r.lat, r.lng]} icon={makeReportIcon(r.disease, r.severity)}>
              <Popup>
                <div className="space-y-1.5 p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: DISEASE_COLORS[r.disease] }}
                    />
                    <span className="font-semibold">{r.disease}</span>
                  </div>
                  <div className="text-muted-foreground">
                    Severity: <span className="font-medium text-foreground">{SEVERITY_LABEL[r.severity]}</span>
                  </div>
                  <div className="text-muted-foreground">
                    {d.toFixed(1)} mi away · {timeAgo(r.created_at)}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {/* Draft (new) report */}
        {draft && (
          <Marker
            position={[draft.lat, draft.lng]}
            icon={draftIcon}
            ref={(m) => {
              draftMarkerRef.current = m;
            }}
            eventHandlers={{
              popupclose: () => setDraft(null),
            }}
          >
            <Popup closeOnClick={false} autoClose={false}>
              <div className="space-y-3 p-3 w-56">
                <div>
                  <div className="text-sm font-semibold">New report</div>
                  <div className="text-xs text-muted-foreground">
                    {draft.lat.toFixed(3)}, {draft.lng.toFixed(3)}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Disease</Label>
                  <Select value={selectedDisease} onValueChange={(v) => setSelectedDisease(v as Disease)}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DISEASES.map((d) => (
                        <SelectItem key={d} value={d} className="text-xs">
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: DISEASE_COLORS[d] }} />
                            {d}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Severity</Label>
                  <div className="flex gap-1.5">
                    {SEVERITIES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedSeverity(s)}
                        className={cn(
                          "flex-1 rounded-md border px-2 py-1.5 text-xs font-medium capitalize transition",
                          selectedSeverity === s
                            ? "border-transparent text-white"
                            : "border-border bg-background hover:bg-muted",
                        )}
                        style={
                          selectedSeverity === s
                            ? {
                                backgroundColor:
                                  s === "high"
                                    ? "hsl(var(--risk-high))"
                                    : s === "medium"
                                    ? "hsl(var(--risk-moderate))"
                                    : "hsl(var(--risk-low))",
                              }
                            : undefined
                        }
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="outline" className="flex-1 h-8 text-xs" onClick={() => setDraft(null)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1 h-8 text-xs"
                    onClick={handleSubmit}
                    disabled={submitting}
                  >
                    {submitting ? "Adding…" : "Add report"}
                  </Button>
                </div>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Locate me button */}
      <button
        type="button"
        onClick={() => {
          if (!navigator.geolocation) return;
          navigator.geolocation.getCurrentPosition(
            (p) => {
              const next = { lat: p.coords.latitude, lng: p.coords.longitude };
              onUserMove(next);
              setFlyToUser({ ...next });
            },
            () => undefined,
            { enableHighAccuracy: true, timeout: 6000 },
          );
        }}
        className="absolute right-3 top-3 z-[1000] rounded-md border bg-card px-3 py-1.5 text-xs font-medium shadow-card hover:bg-accent hover:text-accent-foreground transition-colors"
      >
        Use my location
      </button>

      {/* Hint */}
      <div className="absolute bottom-3 left-3 z-[1000] rounded-md bg-card/95 px-3 py-1.5 text-xs text-muted-foreground shadow-card backdrop-blur">
        Click anywhere to add a mock report · drag the teal pin to move yourself
      </div>
    </div>
  );
}
