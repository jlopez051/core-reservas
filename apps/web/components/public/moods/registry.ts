"use client";

import dynamic from "next/dynamic";
import { contemporaneoPortal } from "@/components/public/moods/contemporaneo";
import type { Mood } from "@/lib/mood";
import type { PortalMoodComponents } from "@/types/mood-components";

/**
 * Per-Mood composition of the public portal (Hito 20a). Typed as `Record<Mood, PortalMoodComponents>`, so
 * adding a Mood to `lib/mood.ts#MOOD_VALUES` without implementing every piece fails to compile.
 *
 * Contemporáneo (the default, and what every tenant that never picked a Mood gets) is imported statically.
 * Editorial and Artesanal are split with `next/dynamic`: each is its own client chunk that a visitor only
 * downloads when the tenant actually uses that Mood. The `import()` stays literal inside every `dynamic()`
 * call so Next can wire SSR preloading for it (no loading flash on hydration).
 */
const editorialPortal: PortalMoodComponents = {
  Header: dynamic(() => import("@/components/public/moods/editorial").then((m) => m.editorialPortal.Header)),
  Intro: dynamic(() => import("@/components/public/moods/editorial").then((m) => m.editorialPortal.Intro)),
  ServiceList: dynamic(() => import("@/components/public/moods/editorial").then((m) => m.editorialPortal.ServiceList)),
  DayPicker: dynamic(() => import("@/components/public/moods/editorial").then((m) => m.editorialPortal.DayPicker)),
  ResourcePicker: dynamic(() => import("@/components/public/moods/editorial").then((m) => m.editorialPortal.ResourcePicker)),
  SlotPicker: dynamic(() => import("@/components/public/moods/editorial").then((m) => m.editorialPortal.SlotPicker)),
  Summary: dynamic(() => import("@/components/public/moods/editorial").then((m) => m.editorialPortal.Summary)),
  summaryPlacement: "after",
  layout: { kind: "classic" },
};

const artesanalPortal: PortalMoodComponents = {
  Header: dynamic(() => import("@/components/public/moods/artesanal").then((m) => m.artesanalPortal.Header)),
  Intro: dynamic(() => import("@/components/public/moods/artesanal").then((m) => m.artesanalPortal.Intro)),
  ServiceList: dynamic(() => import("@/components/public/moods/artesanal").then((m) => m.artesanalPortal.ServiceList)),
  DayPicker: dynamic(() => import("@/components/public/moods/artesanal").then((m) => m.artesanalPortal.DayPicker)),
  ResourcePicker: dynamic(() => import("@/components/public/moods/artesanal").then((m) => m.artesanalPortal.ResourcePicker)),
  SlotPicker: dynamic(() => import("@/components/public/moods/artesanal").then((m) => m.artesanalPortal.SlotPicker)),
  Summary: dynamic(() => import("@/components/public/moods/artesanal").then((m) => m.artesanalPortal.Summary)),
  summaryPlacement: "aside",
  layout: {
    kind: "rail",
    Rail: dynamic(() => import("@/components/public/moods/artesanal").then((m) => m.ArtesanalRail)),
  },
};

const PORTAL_MOODS: Record<Mood, PortalMoodComponents> = {
  contemporaneo: contemporaneoPortal,
  editorial: editorialPortal,
  artesanal: artesanalPortal,
};

/**
 * @param mood the tenant's validated Mood (`PublicTenantDto.mood`)
 * @returns the composition pieces the portal renders for that Mood
 */
export function getPortalMood(mood: Mood): PortalMoodComponents {
  return PORTAL_MOODS[mood];
}
