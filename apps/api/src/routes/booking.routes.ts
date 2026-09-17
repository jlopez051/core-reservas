import { Router } from "express";
import {
  createBooking,
  getBookingById,
  listBookings,
  updateBookingStatus,
} from "../controllers/booking.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";
import { createBookingSchema, updateBookingSchema } from "../schemas/booking.schema";

/**
 * `/api/bookings` — Booking CRUD (Hito 4), auth/RBAC added in Hito 5 (see
 * root CLAUDE.md section 4 and the Hito 5 task scope's RBAC matrix): every
 * verb accepts any authenticated role (`TENANT_ADMIN` or `TENANT_STAFF`) —
 * no per-verb role restriction for this entity, unlike `Resource`/`Service`.
 *
 * No physical `DELETE /api/bookings/:id` — cancelling a booking is
 * `PATCH { status: 'CANCELLED' }` (founder decision).
 */
export const bookingRouter = Router();

bookingRouter.post(
  "/api/bookings",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  validateBody(createBookingSchema),
  createBooking,
);
bookingRouter.get("/api/bookings", authenticate, authorize("TENANT_ADMIN", "TENANT_STAFF"), listBookings);
bookingRouter.get("/api/bookings/:id", authenticate, authorize("TENANT_ADMIN", "TENANT_STAFF"), getBookingById);
bookingRouter.patch(
  "/api/bookings/:id",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  validateBody(updateBookingSchema),
  updateBookingStatus,
);
