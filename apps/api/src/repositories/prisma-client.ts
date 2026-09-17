import { PrismaClient } from "@prisma/client";

/**
 * Single shared Prisma client for the whole process. Per the Clean
 * Architecture split documented in `README.md` (this folder), repositories
 * are the only layer authorized to import `@prisma/client` directly —
 * services and controllers must go through a repository.
 */
export const prisma = new PrismaClient();
