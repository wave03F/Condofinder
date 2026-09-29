import { cn } from "@/lib/utils";

/**
 * Condo Finder brand mark.
 *
 * A rounded "C" with a location pin — mirrors `src/app/icon.svg` so the
 * favicon and the in-app logo read as the same brand.
 *
 * Colors:
 * - The tile uses `currentColor`, so it adapts to light/dark theme when the
 *   parent sets a text color (e.g. `text-foreground`).
 * - The pin dot keeps the sky-blue accent (`#38bdf8`) for a consistent pop.
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("h-7 w-7", className)}
      role="img"
      aria-label="Condo Finder"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Rounded square brand tile — inherits text color of the parent. */}
      <rect width="64" height="64" rx="16" fill="currentColor" />
      {/* Subtle top sheen for a friendly, rounded feel. */}
      <rect width="64" height="64" rx="16" fill="url(#brandSheen)" />
      {/* Rounded "C" — geometric, heavy weight. */}
      <path
        d="M42 23.5 a12.5 12.5 0 1 0 0 17"
        fill="none"
        stroke="#ffffff"
        strokeWidth="7"
        strokeLinecap="round"
      />
      {/* Location dot: nods to 'Finder' / real-estate pin. */}
      <circle cx="44.5" cy="32" r="4" fill="#38bdf8" />
      <defs>
        <linearGradient id="brandSheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.12" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  );
}
