"use client";

import * as React from "react";
import { HoverCard as HoverCardPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * shadcn-style `HoverCard` wrapper over Radix's `HoverCard` primitive
 * (Hito 7, Tanda 2 polish pass). Same exact pattern as
 * `components/ui/popover.tsx`/`components/ui/dialog.tsx` — `radix-ui` is
 * the SAME already-installed meta-package those two use, no new
 * dependency. Verified directly against
 * `node_modules/radix-ui/dist/hover-card.d.ts` (`export * from
 * '@radix-ui/react-hover-card'`) and that package's own
 * `node_modules/@radix-ui/react-hover-card/dist/index.d.ts` before writing
 * this (root CLAUDE.md section 5, "no invented APIs"): `Root`/`Trigger`/
 * `Portal`/`Content` exist under this namespace with the same shape as
 * `Popover`'s.
 *
 * shadcn's own CLI is NOT used to generate this (same reasoning as
 * `dialog.tsx`/`popover.tsx`: it pulls in unapproved packages like
 * `lucide-react` — see Hito 6/7 Tanda 1 notes) — hand-written instead.
 *
 * `HoverCardTrigger` wraps Radix's `Primitive.a` (an anchor element) by
 * default, since the canonical use case is a hover card over a text link.
 * `booking-calendar-view.tsx` uses it over a calendar event `<div>`
 * instead, via `asChild` — Radix's `Slot` mechanism then renders that
 * `<div>` directly (merging the trigger's hover/focus handlers onto it)
 * instead of wrapping it in an actual `<a>`, so no invalid/empty `href`
 * ever reaches the DOM.
 *
 * Same deliberate simplification as `dialog.tsx`/`popover.tsx`: no
 * open/close CSS animation (`animate-in`/`fade-in-0`/etc. belong to the
 * `tailwindcss-animate` / `tw-animate-css` plugin, explicitly NOT
 * installed since Hito 6).
 */
function HoverCard(props: React.ComponentProps<typeof HoverCardPrimitive.Root>) {
  return <HoverCardPrimitive.Root data-slot="hover-card" {...props} />;
}

function HoverCardTrigger(props: React.ComponentProps<typeof HoverCardPrimitive.Trigger>) {
  return <HoverCardPrimitive.Trigger data-slot="hover-card-trigger" {...props} />;
}

function HoverCardContent({
  className,
  align = "center",
  sideOffset = 8,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Content>) {
  return (
    <HoverCardPrimitive.Portal>
      <HoverCardPrimitive.Content
        data-slot="hover-card-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-50 w-72 rounded-lg border border-border bg-card p-4 text-ink shadow-lg outline-none",
          className,
        )}
        {...props}
      />
    </HoverCardPrimitive.Portal>
  );
}

export { HoverCard, HoverCardContent, HoverCardTrigger };
