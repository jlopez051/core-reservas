/** Loading placeholder of one service row or tile (Hito 12 M5), used by every Mood's service list. */
export function ServiceCardSkeleton() {
  return <div aria-hidden="true" className="h-16 w-full animate-pulse rounded-md bg-border motion-reduce:animate-none" />;
}
