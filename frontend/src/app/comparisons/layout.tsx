"use client";

import { RouteGuard } from "@/components/route-guard";

/** Comparison lists are a user feature. */
export default function ComparisonsLayout({ children }: { children: React.ReactNode }) {
  return <RouteGuard allowedRoles={["USER"]}>{children}</RouteGuard>;
}
