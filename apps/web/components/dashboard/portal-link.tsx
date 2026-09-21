"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

/**
 * The public portal link of the tenant (`{origen}/{slug}`) with a "Copiar"
 * button (Hito 12, M3 / B5, `docs/hitos/11b_pulido_marketing.md`: nobody told
 * the owner where his customers book — "el dashboard no muestra el slug").
 *
 * The origin comes from the browser's CURRENT location, never a hardcoded
 * domain: `useSyncExternalStore` with an empty server snapshot, so the server
 * HTML and the first client render agree (no hydration mismatch) and the link
 * fills in right after hydration. Until then nothing is rendered.
 *
 * Feedback is deliberately quiet: the button label flips to "Copiado" for two
 * seconds and a visually hidden `role="status"` region announces it — no toast,
 * no modal. If the Clipboard API is unavailable or refuses (insecure origin,
 * denied permission) the URL field is selected and a short manual-copy hint is
 * shown instead of failing silently.
 */

/** How long the "Copiado" confirmation stays. */
const COPIED_FEEDBACK_MS = 2000;

function subscribeToNothing(): () => void {
  // The origin of a loaded page never changes.
  return () => {};
}
function getClientOrigin(): string {
  return window.location.origin;
}
function getServerOrigin(): string {
  return "";
}

/** `{origin}/{slug}` — the slug is URL-safe by API validation, still encoded defensively. */
export function buildPortalUrl(origin: string, slug: string): string {
  return `${origin}/${encodeURIComponent(slug)}`;
}

type CopyState = "idle" | "copied" | "failed";

export function PortalLink({ slug }: { slug: string }) {
  const origin = useSyncExternalStore(subscribeToNothing, getClientOrigin, getServerOrigin);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  if (origin === "") return null;
  const url = buildPortalUrl(origin, slug);

  async function handleCopy() {
    let next: CopyState = "failed";
    try {
      await navigator.clipboard.writeText(url);
      next = "copied";
    } catch {
      // No Clipboard API / permission denied: leave the text selected for Ctrl+C.
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    setCopyState(next);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopyState("idle"), COPIED_FEEDBACK_MS);
  }

  return (
    <section aria-labelledby="portal-link-heading" className="mb-3 space-y-1.5 px-1">
      <h2 id="portal-link-heading" className="text-xs font-medium text-ink-muted">
        Tu enlace de reservas
      </h2>
      <input
        ref={inputRef}
        type="text"
        readOnly
        value={url}
        aria-label="Enlace público de tu portal de reservas"
        onFocus={(event) => event.currentTarget.select()}
        className="w-full truncate rounded-md border border-input bg-background px-2 py-1.5 text-xs text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
      />
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" className="flex-1" onClick={() => void handleCopy()}>
          {copyState === "copied" ? "Copiado" : "Copiar"}
        </Button>
        <Button asChild size="sm" variant="ghost">
          <a href={url} target="_blank" rel="noopener noreferrer">
            Abrir<span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
        </Button>
      </div>
      <p role="status" className={copyState === "failed" ? "text-xs text-status-cancelled" : "sr-only"}>
        {copyState === "copied" && "Enlace copiado."}
        {copyState === "failed" && "No se pudo copiar. Selecciona el enlace y cópialo a mano."}
      </p>
    </section>
  );
}
