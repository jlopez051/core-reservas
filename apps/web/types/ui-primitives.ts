import type { ReactNode } from "react";

/**
 * Contracts of the shared dashboard primitives (Hito 21a §6, "Piezas
 * compartidas"): `components/dashboard/primitives/`. Used by the CRM profile
 * (Hito 20g) and the resource/staff views. They only read theme tokens, so
 * colors and fonts come from the active Mood.
 */

export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

export interface EntityHeaderProps {
  name: string;
  /** Monogram shown instead of a photo (e.g. `getInitials(name)`). */
  initials: string;
  /** Hito 23a: optional https photo (service, product). The monogram stays
   * behind it and shows if the image fails to load. */
  imageUrl?: string | null;
  /** Secondary facts, rendered as one line separated by middots. */
  meta: string[];
  /** Badges next to the name (segment, "Poco fiable"…). */
  status?: ReactNode;
  actions?: ReactNode;
  /** Extra row under the meta line (e.g. tags). Not in the 21a contract;
   * optional so the contract's props stay valid as-is. */
  children?: ReactNode;
}

export interface StatTileProps {
  label: string;
  value: string;
  /** Short comparison next to the value ("+12 %", "frente a 32 €"). */
  delta?: string;
  hint?: string;
}

export interface StatRowProps {
  /** 2 to 4 `StatTile`s. */
  children: ReactNode;
  /** Accessible name of the group. */
  label?: string;
}

export interface SectionProps {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}

export interface TabNavItem {
  /** Full link, path plus query (e.g. `/clients/1?tab=resumen`). */
  href: string;
  label: string;
  count?: number;
}

export interface TabNavProps {
  items: TabNavItem[];
  /** Accessible name of the navigation. */
  label?: string;
}
