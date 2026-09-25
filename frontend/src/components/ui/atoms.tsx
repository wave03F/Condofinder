import { cn } from "@/lib/utils";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

/** Thin uppercase eyebrow label, echoing the skiper39 hero caption. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "text-xs uppercase leading-tight tracking-[0.2em] text-black/40",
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
        "inline-flex items-center rounded-full border border-black/15 px-2.5 py-0.5 text-xs uppercase tracking-wide text-black/70",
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
      className={cn("mb-1 block text-[11px] uppercase tracking-[0.15em] text-black/50", className)}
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
        "w-full rounded-none border-0 border-b border-black/20 bg-transparent px-0 py-2 text-sm text-black",
        "placeholder:text-black/30 focus:border-black focus:outline-none focus:ring-0",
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
        "w-full cursor-pointer rounded-none border-0 border-b border-black/20 bg-transparent px-0 py-2 text-sm text-black",
        "focus:border-black focus:outline-none focus:ring-0",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

/** Solid black CTA button. */
export function Button({
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full bg-black px-6 py-2.5 text-xs uppercase tracking-[0.15em] text-white",
        "transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** Outline (ghost) button. */
export function GhostButton({
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full border border-black/20 px-5 py-2 text-xs uppercase tracking-[0.15em] text-black",
        "transition-colors hover:border-black disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** Simple spinner. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block h-4 w-4 animate-spin rounded-full border-2 border-black/20 border-t-black",
        className,
      )}
      role="status"
      aria-label="Loading"
    />
  );
}

/** Full-width empty/error state. */
export function Notice({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "border border-black/10 px-6 py-10 text-center text-sm text-black/50",
        className,
      )}
    >
      {children}
    </div>
  );
}
