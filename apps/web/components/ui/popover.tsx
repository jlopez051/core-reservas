"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * shadcn-style `Popover` wrapper over Radix's `Popover` primitive (Hito 7,
 * Tanda 2 — new common UI infra, same spirit as `components/ui/dialog.tsx`
 * from Tanda 1's Fase 0). `radix-ui` is the SAME already-installed
 * meta-package `dialog.tsx`/`button.tsx` use — no new dependency. Verified
 * directly against `node_modules/radix-ui/dist/popover.d.ts` (`export *
 * from '@radix-ui/react-popover'`) and that package's own `.d.ts` before
 * writing this (root CLAUDE.md section 5, "no invented APIs"): `Root`/
 * `Trigger`/`Portal`/`Content`/`Anchor`/`Close` all exist under this
 * namespace with the same shape as `Dialog`'s.
 *
 * Used by `app/(dashboard)/page.tsx`'s date selector to host
 * `react-day-picker`'s `DayPicker` in a floating panel anchored to a
 * trigger button, instead of a permanently-visible calendar grid.
 *
 * Same deliberate simplification as `dialog.tsx`: no open/close CSS
 * animation (`animate-in`/`fade-in-0`/etc. belong to the `tailwindcss-animate`
 * / `tw-animate-css` plugin, explicitly NOT installed since Hito 6).
 */
function Popover(props: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger(props: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverContent({
  className,
  align = "start",
  sideOffset = 8,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-50 w-auto rounded-lg border border-border bg-card p-3 text-ink shadow-lg outline-none",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverContent, PopoverTrigger };
