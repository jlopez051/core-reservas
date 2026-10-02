import { z } from "zod";
import { CRM_TAG_COLOR_KEYS } from "@core-reservas/types";
import { isValidNoteBody, isValidTagName, NOTE_BODY_MAX_LENGTH, TAG_NAME_MAX_LENGTH } from "../validation/crm-records.rules";

/**
 * Request bodies for the CRM's write endpoints (Hito 20, parte B). `.strict()`
 * so an unexpected field (e.g. `tenantId`, `operatorId`) is a `400`, never
 * silently accepted: both always come from the session.
 */

export const createUserNoteSchema = z
  .object({
    body: z.string().refine(isValidNoteBody, `body must be 1-${NOTE_BODY_MAX_LENGTH} non-blank characters`),
  })
  .strict();

export const createTagSchema = z
  .object({
    name: z.string().refine(isValidTagName, `name must be 1-${TAG_NAME_MAX_LENGTH} non-blank characters`),
    colorKey: z.enum(CRM_TAG_COLOR_KEYS),
  })
  .strict();

export const updateTagSchema = createTagSchema.partial().strict();

/** `POST /api/crm/users/:id/anonymize` (Hito 20f, A4). The exact value is
 * checked in `crm.service.ts#anonymizeUser`. */
export const anonymizeUserSchema = z
  .object({
    confirmation: z.string().max(20),
  })
  .strict();

export type AnonymizeUserInput = z.infer<typeof anonymizeUserSchema>;
export type CreateUserNoteInput = z.infer<typeof createUserNoteSchema>;
export type CreateTagInput = z.infer<typeof createTagSchema>;
export type UpdateTagInput = z.infer<typeof updateTagSchema>;
