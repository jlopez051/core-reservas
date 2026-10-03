"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { apiUploadImage, isApiRequestError } from "@/lib/api-client";

/** Mirrors `apps/api/src/validation/image-upload.rules.ts` (checked again there by the file's bytes). */
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_BYTES = 5 * 1024 * 1024;

/** The message to show for a failed upload; server messages for these codes are already written for the business. */
function uploadErrorMessage(err: unknown): string {
  if (isApiRequestError(err)) {
    switch (err.code) {
      case "UPLOADS_NOT_CONFIGURED":
        return "La subida de imágenes aún no está activada. De momento, pega la dirección (https) de la imagen.";
      case "INVALID_IMAGE":
      case "IMAGE_TOO_LARGE":
      case "RATE_LIMITED":
      case "STORAGE_UNAVAILABLE":
        return err.message;
      case "NETWORK_ERROR":
        return "No se pudo contactar con el servidor. Revisa la conexión e inténtalo de nuevo.";
    }
  }
  return "No se pudo subir la imagen. Inténtalo de nuevo.";
}

/**
 * "Subir imagen" next to an image-URL field (Hito 25c, F8). Uploads the chosen file through `POST /api/uploads/images`
 * and hands the resulting URL to `onUploaded`, which fills the same field a pasted URL would. Checks type and size
 * first so an obvious mistake costs no upload; the API checks again by the file's bytes.
 *
 * @param describedFor - Label of the field it fills, for the button's accessible name ("Subir imagen: Foto").
 */
export function ImageUploadButton({
  onUploaded,
  describedFor,
  disabled = false,
}: {
  onUploaded: (url: string) => void;
  describedFor: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const statusId = useId();
  const [state, setState] = useState<{ kind: "idle" } | { kind: "uploading" } | { kind: "done" } | { kind: "error"; message: string }>({ kind: "idle" });

  async function handleFile(file: File) {
    if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
      setState({ kind: "error", message: "Elige una imagen JPG, PNG o WebP." });
      return;
    }
    if (file.size > MAX_BYTES) {
      setState({ kind: "error", message: "La imagen pesa más de 5 MB. Redúcela y vuelve a intentarlo." });
      return;
    }
    setState({ kind: "uploading" });
    try {
      const { url } = await apiUploadImage(file);
      onUploaded(url);
      setState({ kind: "done" });
    } catch (err) {
      setState({ kind: "error", message: uploadErrorMessage(err) });
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Reset so choosing the same file again fires `change` again.
          event.target.value = "";
          if (file) void handleFile(file);
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || state.kind === "uploading"}
        aria-label={`Subir imagen: ${describedFor}`}
        aria-describedby={statusId}
        onClick={() => inputRef.current?.click()}
      >
        {state.kind === "uploading" ? "Subiendo…" : "Subir imagen"}
      </Button>
      <p id={statusId} role="status" className={state.kind === "error" ? "text-xs text-status-cancelled" : "text-xs text-ink-muted"}>
        {state.kind === "error" ? state.message : state.kind === "done" ? "Imagen subida. Guarda los cambios para usarla." : "JPG, PNG o WebP, hasta 5 MB."}
      </p>
    </div>
  );
}
