"use client";

import { useState } from "react";

/**
 * Share / copy-link control for a listing. Uses the Web Share API when
 * available (mobile), otherwise falls back to copying the URL to the clipboard.
 * The URL is derived from the current origin so it works on any deployment.
 */
export function ShareButton({
  path,
  title,
  className,
}: {
  /** Path to share, e.g. `/listings/abc`. */
  path: string;
  title?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;

    // Prefer native share sheet on supporting devices.
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: title ?? "Condo Finder", url });
        return;
      } catch {
        // User cancelled or share failed — fall through to clipboard.
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked — last-resort prompt.
      if (typeof window !== "undefined") window.prompt("Copy this link:", url);
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      className={
        className ??
        "inline-flex items-center justify-center gap-2 rounded-full border border-border px-5 py-2 text-xs uppercase tracking-[0.15em] text-foreground transition-colors hover:border-foreground"
      }
    >
      {copied ? "Link copied ✓" : "Share"}
    </button>
  );
}
