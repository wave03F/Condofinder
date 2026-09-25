"use client";

import { RouteGuard } from "@/components/route-guard";

/** All /agent/* pages require an authenticated AGENT. */
export default function AgentLayout({ children }: { children: React.ReactNode }) {
  return <RouteGuard allowedRoles={["AGENT"]}>{children}</RouteGuard>;
}
