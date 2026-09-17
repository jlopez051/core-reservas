"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/**
 * Clears the session cookie via `POST /api/auth/logout` (relative URL —
 * same-origin thanks to the `next.config.ts` rewrite, so the cookie is
 * sent/cleared with zero extra configuration) and sends the operator back
 * to `/login`. A subsequent visit to `/` will be caught by `proxy.ts`
 * (cookie gone) before it even reaches the dashboard layout.
 */
export function LogoutButton() {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={handleLogout} disabled={isLoggingOut} className="w-full">
      {isLoggingOut ? "Cerrando sesión…" : "Cerrar sesión"}
    </Button>
  );
}
