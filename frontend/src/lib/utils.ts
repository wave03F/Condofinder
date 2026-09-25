import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge Tailwind CSS class names conditionally.
 * `clsx` resolves conditional/array class inputs and `twMerge` de-duplicates
 * conflicting Tailwind utilities (e.g. `p-2 p-4` -> `p-4`).
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
