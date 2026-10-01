import { z } from "zod";

/** Upper bound for the monthly goal: rejects typos with extra zeros, far
 * above any SMB's monthly revenue in any currency we format. */
const MAX_MONTHLY_REVENUE_GOAL = 1_000_000_000;

/**
 * Request body of `PUT /api/analytics/finance/goal` (Hito 20b, F7).
 * `null` clears the goal. `.strict()` so the endpoint can never be used to
 * write any other `configJson` key.
 */
export const setMonthlyRevenueGoalSchema = z
  .object({
    monthlyRevenueGoal: z
      .number()
      .positive("monthlyRevenueGoal must be greater than 0")
      .max(MAX_MONTHLY_REVENUE_GOAL, "monthlyRevenueGoal is too large")
      .nullable(),
  })
  .strict();

export type SetMonthlyRevenueGoalInput = z.infer<typeof setMonthlyRevenueGoalSchema>;
