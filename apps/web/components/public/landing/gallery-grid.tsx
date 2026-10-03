"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { copy } from "@/lib/public-copy";
import type { LandingConfig } from "@/types/public";
import { LandingImage } from "./landing-image";

/**
 * The landing's gallery (Hito 24c, F4): each photo opens full screen in a native `<dialog>` (focus trap, Escape
 * and focus return come from the browser), with previous/next buttons and the arrow keys. No library.
 * Without JavaScript the grid still shows every photo; only the enlarging is lost.
 */
export function GalleryGrid({
  gallery,
  imageRadius,
  tenantName,
}: {
  gallery: LandingConfig["gallery"];
  imageRadius: string;
  tenantName: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const total = gallery.length;
  // 3+ photos: a mosaic with the first one twice as big; 1-2 photos: plain columns.
  const mosaic = total >= 3;

  const open = (next: number) => {
    setIndex(next);
    dialogRef.current?.showModal();
  };
  const close = () => dialogRef.current?.close();
  const step = (delta: number) => setIndex((current) => (current === null ? current : (current + delta + total) % total));
  const current = index === null ? null : gallery[index];

  return (
    <>
      <ul
        className={cn(
          "grid gap-2.5",
          mosaic ? "auto-rows-[140px] grid-cols-2 md:auto-rows-[200px] md:grid-cols-4" : total === 2 ? "sm:grid-cols-2" : "",
        )}
      >
        {gallery.map((image, itemIndex) => (
          <li
            key={itemIndex}
            className={cn(
              "overflow-hidden bg-[color-mix(in_oklab,var(--brand-primary)_10%,var(--card))]",
              imageRadius,
              mosaic ? (itemIndex === 0 ? "col-span-2 row-span-2" : "") : "aspect-[4/3]",
            )}
          >
            <button
              type="button"
              onClick={() => open(itemIndex)}
              aria-label={copy("gallery.open", { index: itemIndex + 1, total })}
              className={cn("block h-full w-full cursor-zoom-in", FOCUS_OUTLINE)}
            >
              <LandingImage src={image.url} alt={image.alt} className="h-full w-full object-cover" />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label={copy("gallery.dialog", { tenantName })}
        onClose={() => setIndex(null)}
        onClick={(event) => {
          // A click on the dark backdrop (the dialog element itself, not its content) closes it.
          if (event.target === event.currentTarget) {
            close();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") {
            step(1);
          } else if (event.key === "ArrowLeft") {
            step(-1);
          }
        }}
        className="m-0 h-svh max-h-none w-screen max-w-none bg-neutral-950 p-0 text-white backdrop:bg-neutral-950"
      >
        {current && index !== null ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <p aria-live="polite">{copy("gallery.counter", { index: index + 1, total })}</p>
              {/* Focus starts on "Cerrar": the photo has just been rendered, so the browser found nothing to focus. */}
              <button type="button" autoFocus onClick={close} className="rounded-md px-3 py-2 font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                {copy("gallery.close")}
              </button>
            </div>
            <figure className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 pb-4">
              <LandingImage key={current.url} src={current.url} alt={current.alt} eager className="max-h-full min-h-0 max-w-full object-contain" />
              {current.alt ? <figcaption className="text-center text-sm text-white/80">{current.alt}</figcaption> : null}
            </figure>
            {total > 1 ? (
              <div className="flex justify-center gap-3 px-4 pb-5">
                <GalleryStep label={copy("gallery.prev")} onClick={() => step(-1)} glyph="‹" />
                <GalleryStep label={copy("gallery.next")} onClick={() => step(1)} glyph="›" />
              </div>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}

function GalleryStep({ label, onClick, glyph }: { label: string; onClick: () => void; glyph: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-12 items-center justify-center rounded-full border border-white/40 text-3xl leading-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      <span aria-hidden="true">{glyph}</span>
    </button>
  );
}
