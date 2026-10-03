import express, { type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { ImageTooLargeError, InvalidImageError } from "../errors/domain-error";
import { ALLOWED_IMAGE_TYPES, IMAGE_UPLOAD_MAX_BYTES } from "../validation/image-upload.rules";

const parseRaw = express.raw({ type: [...ALLOWED_IMAGE_TYPES], limit: IMAGE_UPLOAD_MAX_BYTES });

/**
 * Reads an image upload's body as a `Buffer` (Hito 25c). Only the three image `Content-Type`s are parsed; any other
 * leaves no `Buffer` and the service answers `400 INVALID_IMAGE`. The parser stops reading past 5 MB, and its errors
 * become domain errors here (`413 IMAGE_TOO_LARGE`, else `400 INVALID_IMAGE`) instead of a generic `500`.
 */
export const rawImageBody: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  parseRaw(req, res, (err?: unknown) => {
    if (!err) {
      next();
      return;
    }
    const type = typeof err === "object" && err !== null && "type" in err ? (err as { type: unknown }).type : null;
    next(type === "entity.too.large" ? new ImageTooLargeError("La imagen pesa más de 5 MB.") : new InvalidImageError("Sube una imagen JPG, PNG o WebP."));
  });
};
