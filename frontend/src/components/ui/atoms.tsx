import { cn } from "@/lib/utils";
import { forwardRef } from "react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

/**
 * Shared UI atoms. Colors use theme tokens (foreground / muted-foreground /
 * border / background) so they adapt to light and dark mode automatically.
 */

/** Thin uppercase eyebrow label. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "text-xs uppercase leading-tight tracking-[0.2em] text-muted-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Hairline-bordered pill used for amenities, property type, distance, etc. */
export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-border px-2.5 py-0.5 text-xs uppercase tracking-wide text-foreground/70",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Field label. */
export function FieldLabel({ className, children, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "mb-1 block text-[11px] uppercase tracking-[0.15em] text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </label>
  );
}

/** Minimal text/number input with an underline-style focus ring. */
export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-none border-0 border-b border-border bg-transparent px-0 py-2 text-sm text-foreground",
        "placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus:ring-0",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
      {...props}
    />
  );
}

/** Minimal select. */
export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full cursor-pointer rounded-none border-0 border-b border-border bg-transparent px-0 py-2 text-sm text-foreground",
        "focus:border-foreground focus:outline-none focus:ring-0",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

/** Solid CTA button (foreground on background). */
export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }
>(function Button({ className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full bg-foreground px-6 py-2.5 text-xs uppercase tracking-[0.15em] text-background",
        "transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

/** Outline (ghost) button. */
export const GhostButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }
>(function GhostButton({ className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full border border-border px-5 py-2 text-xs uppercase tracking-[0.15em] text-foreground",
        "transition-colors hover:border-foreground disabled:cursor-not-allowed disabled:opacity-40",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

/** Simple spinner. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block h-4 w-4 animate-spin rounded-full border-2 border-border border-t-foreground",
        className,
      )}
      role="status"
      aria-label="Loading"
    />
  );
}

/**
 * Full-width empty/error/status state.
 *
 * `tone` controls the ARIA live semantics so screen readers announce dynamic
 * messages: "error" -> role="alert" (assertive), "status" -> role="status"
 * (polite). The default "muted" is for static empty states and is not announced.
 */
export function Notice({
  children,
  className,
  tone = "muted",
}: {
  children: ReactNode;
  className?: string;
  tone?: "muted" | "status" | "error";
}) {
  const live =
    tone === "error"
      ? { role: "alert" as const, "aria-live": "assertive" as const }
      : tone === "status"
        ? { role: "status" as const, "aria-live": "polite" as const }
        : {};
  return (
    <div
      {...live}
      className={cn(
        "border border-border px-6 py-10 text-center text-sm text-muted-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Shimmering placeholder block used for loading states. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse rounded bg-muted", className)} aria-hidden="true" />
  );
}

/** Card-shaped skeleton matching ListingCard's layout, for search/favorites grids. */
export function ListingCardSkeleton() {
  return (
    <div className="flex flex-col justify-between border border-border p-5">
      <div>
        <div className="flex items-start justify-between gap-3">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-4 w-10" />
        </div>
        <Skeleton className="mt-3 h-5 w-full" />
        <Skeleton className="mt-2 h-5 w-3/4" />
        <Skeleton className="mt-2 h-3 w-1/2" />
      </div>
      <div className="mt-5 flex items-end justify-between">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  );
}
