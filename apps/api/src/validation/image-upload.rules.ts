/**
 * Pure rules of the image upload (Hito 25c, F8; gate 4.3 approved by Juan on 2026-10-03). No I/O; unit-tested in
 * `image-upload.rules.test.ts`.
 *
 * The type is decided by the file's first bytes (its "magic number"), never by its name or the `Content-Type` the
 * browser sent: a renamed file or a forged header cannot get anything but a real JPEG, PNG or WebP stored. SVG is
 * excluded on purpose (it is XML and can carry scripts).
 */

export const IMAGE_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

const EXTENSIONS: Record<AllowedImageType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return bytes.length >= offset + signature.length && signature.every((value, index) => bytes[offset + index] === value);
}

/** `"RIFF"` and `"WEBP"` as ASCII bytes. */
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

/** The image type the bytes really are, or `null` for anything else (including an empty or truncated file). */
export function detectImageType(bytes: Uint8Array): AllowedImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff]) && bytes.length > 3) {
    return "image/jpeg";
  }
  if (startsWith(bytes, PNG_SIGNATURE) && bytes.length > PNG_SIGNATURE.length) {
    return "image/png";
  }
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8) && bytes.length > 12) {
    return "image/webp";
  }
  return null;
}

export function isAllowedImageType(value: string): value is AllowedImageType {
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(value);
}

/**
 * Storage path of one upload: `{tenantId}/{uuid}.{ext}`. The tenant id comes from the session, the name is random:
 * nothing the client sends ends up in the path, so one business can never write into another's folder or overwrite
 * a file.
 */
export function buildImageObjectKey(tenantId: string, type: AllowedImageType, id: string): string {
  return `${tenantId}/${id}.${EXTENSIONS[type]}`;
}
