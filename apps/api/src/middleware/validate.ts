import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { ValidationError } from "../errors/domain-error";

/**
 * Generic Express middleware factory: validates `req.body` against a Zod
 * schema and replaces it with the parsed (typed) value on success. On
 * failure, forwards a {@link ValidationError} to the global error handler
 * (HTTP 400), so route handlers never see a malformed body.
 *
 * This is request-shape validation only (types, required fields, format).
 * It is not an authentication/authorization middleware.
 *
 * @param schema - the Zod schema the request body must satisfy.
 */
export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const details = result.error.issues
        .map((issue) => `${issue.path.join(".") || "(body)"}: ${issue.message}`)
        .join("; ");
      next(new ValidationError(`Invalid request body: ${details}`));
      return;
    }

    req.body = result.data;
    next();
  };
}
