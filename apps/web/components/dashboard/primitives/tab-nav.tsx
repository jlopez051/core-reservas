"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import type { TabNavProps } from "@/types/ui-primitives";

/**
 * Profile tabs as links (Hito 21a §6), so each tab can be shared and
 * reloaded. The active tab is the item whose `href` equals the current path
 * plus query; when none matches (e.g. no `?tab=` yet) the first one is.
 * Scrolls sideways on narrow screens instead of wrapping.
 */
export function TabNav({ items, label = "Secciones" }: TabNavProps) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const current = search.length > 0 ? `${pathname}?${search}` : pathname;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.href === current),
  );

  return (
    <nav aria-label={label} className="-mx-1 overflow-x-auto border-b border-border">
      <ul className="flex min-w-max gap-1 px-1">
        {items.map((item, index) => {
          const active = index === activeIndex;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "border-primary font-medium text-ink" : "border-transparent text-ink-muted hover:text-ink",
                )}
              >
                {item.label}
                {item.count !== undefined && <span className="text-xs text-ink-muted tabular-nums">{item.count}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
