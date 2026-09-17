import { Router } from "express";
import { getHealth } from "../controllers/health.controller";

/** Trivial, non-business routes used for local dev and uptime checks. */
export const healthRouter = Router();

healthRouter.get("/health", getHealth);
