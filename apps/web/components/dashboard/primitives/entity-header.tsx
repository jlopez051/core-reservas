import { LandingImage } from "@/components/public/landing/landing-image";
import type { EntityHeaderProps } from "@/types/ui-primitives";

/**
 * Header of an entity profile (customer, resource, staff member), Hito 21a
 * §6: monogram, name, status badges, one meta line and actions. The
 * monogram is neutral (`bg-muted`), so the brand color stays for accents.
 */
export function EntityHeader({ name, initials, meta, status, actions, children, imageUrl }: EntityHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
      <div className="flex min-w-0 items-center gap-4">
        <span
          aria-hidden="true"
          className={`mood-heading relative flex shrink-0 items-center justify-center overflow-hidden bg-muted text-lg text-ink ${
            imageUrl ? "size-20 rounded-lg" : "size-14 rounded-full"
          }`}
        >
          {initials}
          {imageUrl && <LandingImage src={imageUrl} alt="" eager className="absolute inset-0 size-full object-cover" />}
        </span>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="mood-heading truncate text-2xl leading-tight text-ink">{name}</h1>
            {status}
          </div>
          {meta.length > 0 && <p className="text-sm text-ink-muted">{meta.join(" · ")}</p>}
          {children}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
