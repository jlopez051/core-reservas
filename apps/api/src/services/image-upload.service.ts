import { randomUUID } from "node:crypto";
import { parseStorageConfig, type StorageConfig } from "../config/storage-config";
import { ImageTooLargeError, InvalidImageError, StorageUnavailableError, UploadsNotConfiguredError } from "../errors/domain-error";
import { publicObjectUrl, uploadObject } from "../infrastructure/storage/supabase-storage-client";
import { buildImageObjectKey, detectImageType, IMAGE_UPLOAD_MAX_BYTES } from "../validation/image-upload.rules";

/** Read once at import: a half-set or invalid configuration fails the process start (same policy as the secrets). */
const STORAGE_CONFIG: StorageConfig | null = parseStorageConfig(process.env);

/**
 * Image uploads from the panel (Hito 25c, F8; gate 4.3 approved by Juan on 2026-10-03). The resulting public URL is
 * what the editor then saves in the fields that already hold image URLs (cover, gallery, team, services, products).
 */
export const imageUploadService = {
  /**
   * @param tenantId - From the session (`req.auth.tenantId`), never from the request.
   * @param body - Raw request body (`middleware/raw-image-body.ts`); anything that is not a `Buffer` is rejected.
   * @param config - Injectable for tests; defaults to the environment's.
   * @returns The public URL of the stored image.
   * @throws UploadsNotConfiguredError (503) without storage settings.
   * @throws ImageTooLargeError (413) above `IMAGE_UPLOAD_MAX_BYTES`.
   * @throws InvalidImageError (400) for an empty body or bytes that are not a JPEG, PNG or WebP image.
   * @throws StorageUnavailableError (502) when the storage provider fails.
   */
  async uploadImage(tenantId: string, body: unknown, config: StorageConfig | null = STORAGE_CONFIG): Promise<{ url: string }> {
    if (!config) {
      throw new UploadsNotConfiguredError("La subida de imágenes no está configurada en este servidor.");
    }
    if (!Buffer.isBuffer(body) || body.length === 0) {
      throw new InvalidImageError("Sube una imagen JPG, PNG o WebP.");
    }
    if (body.length > IMAGE_UPLOAD_MAX_BYTES) {
      throw new ImageTooLargeError("La imagen pesa más de 5 MB.");
    }
    const type = detectImageType(body);
    if (!type) {
      throw new InvalidImageError("Sube una imagen JPG, PNG o WebP.");
    }
    const key = buildImageObjectKey(tenantId, type, randomUUID());
    try {
      await uploadObject(config, key, body, type);
    } catch (err) {
      // No PII and no secret: tenant id, size, type and the HTTP status at most.
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(`[image-upload] storage failed tenantId=${tenantId} bytes=${body.length} type=${type}: ${reason}`);
      throw new StorageUnavailableError("No se pudo guardar la imagen. Inténtalo de nuevo.");
    }
    return { url: publicObjectUrl(config, key) };
  },
};
