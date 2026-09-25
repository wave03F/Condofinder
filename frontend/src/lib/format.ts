/** Formatting helpers for THB currency, areas, and distances. */

const bahtFormatter = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-US");

/** Format a THB amount, e.g. 2500000 -> "฿2,500,000". */
export function formatBaht(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return bahtFormatter.format(value);
}

/** Compact THB, e.g. 2500000 -> "฿2.5M". */
export function formatBahtCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (value >= 1_000_000) return `฿${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}M`;
  if (value >= 1_000) return `฿${(value / 1_000).toFixed(0)}K`;
  return `฿${numberFormatter.format(value)}`;
}

/** Format an integer with thousands separators. */
export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return numberFormatter.format(value);
}

/** Format a distance in metres, e.g. 1234 -> "1.23 km", 420 -> "420 m". */
export function formatDistance(meters: number | null | undefined): string {
  if (meters === null || meters === undefined || Number.isNaN(meters)) return "—";
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

/** Format square metres, e.g. 45.5 -> "45.5 m²". */
export function formatArea(sqm: number | null | undefined): string {
  if (sqm === null || sqm === undefined || Number.isNaN(sqm)) return "—";
  return `${numberFormatter.format(sqm)} m²`;
}
