"use client";

import { RouteGuard } from "@/components/route-guard";

/** Account settings are available to any authenticated user (any role). */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <RouteGuard>{children}</RouteGuard>;
}
