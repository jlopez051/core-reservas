import { cn } from "@/lib/utils";

/** Small check used with the fill on a SELECTED slot/chip so selection never relies on colour alone (`10a` R8). */
export function CheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className={cn("mr-1 inline-block shrink-0", className)}>
      <path d="M2 6.5L4.5 9L10 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
