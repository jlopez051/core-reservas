/**
 * Deterministic initials avatar (Hito 17a, `docs/hitos/16a_design_blueprint.md`
 * §3.2: "una iniciales-avatar con color determinista (derivado del nombre,
 * no de la marca del tenant, para que sean distinguibles entre sí) da más
 * superficie de reconocimiento visual que una celda de texto en una
 * tabla"). Used by the Resources Bento grid (`app/(dashboard)/resources/page.tsx`).
 *
 * The color is picked from a small HAND-PICKED palette (not an arbitrary
 * HSL hash) so every pairing is already WCAG AA for its own text — this is
 * deliberately NOT run through `lib/contrast.ts#getAccessibleBrandColors`
 * (that function exists for the ONE tenant brand color; this is a separate,
 * per-entity, name-derived identity signal that must stay visually distinct
 * FROM the brand color, never derived from it — `16a` §3.2 is explicit
 * about this).
 */
const PALETTE: ReadonlyArray<{ bg: string; fg: string }> = [
  { bg: "#e0e7ff", fg: "#3730a3" }, // indigo
  { bg: "#fce7f3", fg: "#9d174d" }, // pink
  { bg: "#dcfce7", fg: "#166534" }, // green
  { bg: "#fef3c7", fg: "#92400e" }, // amber
  { bg: "#dbeafe", fg: "#1e40af" }, // blue
  { bg: "#f3e8ff", fg: "#6b21a8" }, // purple
  { bg: "#ffe4e6", fg: "#9f1239" }, // rose
  { bg: "#ccfbf1", fg: "#115e59" }, // teal
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0; // keep it a 32-bit int
  }
  return Math.abs(hash);
}

/** First letter of up to the first 2 words, e.g. "Sala Norte" -> "SN", "Ana" -> "A". */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0]?.[0] ?? "";
  const second = words.length > 1 ? (words[1]?.[0] ?? "") : "";
  return (first + second).toUpperCase();
}

export function InitialsAvatar({ name, className }: { name: string; className?: string }) {
  const initials = getInitials(name);
  const { bg, fg } = PALETTE[hashString(name) % PALETTE.length] ?? PALETTE[0]!;
  return (
    <span
      aria-hidden="true"
      className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${className ?? ""}`}
      style={{ backgroundColor: bg, color: fg }}
    >
      {initials}
    </span>
  );
}
