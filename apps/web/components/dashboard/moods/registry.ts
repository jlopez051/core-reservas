import type { Mood } from "@/lib/mood";
import type { DashboardMoodComponents } from "@/types/mood-components";
import { artesanalDashboard } from "./artesanal";
import { contemporaneoDashboard } from "./contemporaneo";
import { editorialDashboard } from "./editorial";

/**
 * Dashboard composition per Mood (Hito 20a). Imported statically, unlike the portal's registry: the panel is
 * an authenticated desktop tool where the three `DayOverview`s together are a few KB, not the anonymous
 * mobile first load the portal's `next/dynamic` split protects.
 */
const DASHBOARD_MOODS: Record<Mood, DashboardMoodComponents> = {
  contemporaneo: contemporaneoDashboard,
  editorial: editorialDashboard,
  artesanal: artesanalDashboard,
};

export function getDashboardMood(mood: Mood): DashboardMoodComponents {
  return DASHBOARD_MOODS[mood];
}
