# Repositories

Data-access layer. Each repository wraps Prisma queries for a single
domain entity (`Tenant`, `User`, `Resource`, `Service`, `Booking`) and is
the *only* layer allowed to import `@prisma/client` directly.

`prisma-client.ts` holds the single shared `PrismaClient` instance for the
process — import `prisma` from there, never instantiate a new client
elsewhere.

`tenant.repository.ts` (Hito 2) is the first real repository, added
alongside `services/tenant.service.ts` and `controllers/tenant.controller.ts`.
Future repositories (`user.repository.ts`, `resource.repository.ts`, etc.)
should follow the same shape: a plain object of async functions wrapping
Prisma calls, no business logic, no HTTP concerns.
