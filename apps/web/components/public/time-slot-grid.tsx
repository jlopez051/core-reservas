/** Loading placeholder of the step-2 hours (Hito 12 M5), shown while the resources load. */
export function TimeSlotGridSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-4 gap-2 sm:grid-cols-5">
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-sm bg-border motion-reduce:animate-none" />
      ))}
    </div>
  );
}
