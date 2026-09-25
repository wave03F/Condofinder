"use client";

import { RouteGuard } from "@/components/route-guard";

/** Favorites are a user feature. */
export default function FavoritesLayout({ children }: { children: React.ReactNode }) {
  return <RouteGuard allowedRoles={["USER"]}>{children}</RouteGuard>;
}
