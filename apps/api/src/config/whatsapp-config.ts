/**
 * WhatsApp Cloud API settings (WhatsApp fase 1): Meta's Graph API, reached with `fetch` (no SDK, no new
 * dependency). Pure parser, unit-tested in `whatsapp-config.test.ts`.
 *
 * `WHATSAPP_ACCESS_TOKEN` is the permanent token of a Meta "system user" of the platform's business portfolio: it can
 * send messages from every number of the platform's WhatsApp Business account. It lives only in `apps/api`'s
 * environment and is never logged, printed or put in an error message (root CLAUDE.md, section 4).
 */

export interface WhatsAppConfig {
  accessToken: string;
  /** Graph API version segment, e.g. `v23.0`. */
  graphApiVersion: string;
}

export class WhatsAppConfigError extends Error {}

/** Default Graph API version; `WHATSAPP_GRAPH_API_VERSION` overrides it when Meta retires this one. */
export const DEFAULT_GRAPH_API_VERSION = "v23.0";

const GRAPH_API_VERSION_PATTERN = /^v\d{1,3}\.\d{1,3}$/;

/**
 * @returns the settings, or `null` when WhatsApp is simply not set up (`WHATSAPP_ACCESS_TOKEN` unset or blank):
 *   notices then keep going out by email only.
 * @throws WhatsAppConfigError when `WHATSAPP_GRAPH_API_VERSION` is not like `v23.0`. The message names the rule,
 *   never a value.
 */
export function parseWhatsAppConfig(env: Readonly<Record<string, string | undefined>>): WhatsAppConfig | null {
  const accessToken = env.WHATSAPP_ACCESS_TOKEN?.trim() ?? "";
  if (!accessToken) {
    return null;
  }
  const graphApiVersion = env.WHATSAPP_GRAPH_API_VERSION?.trim() || DEFAULT_GRAPH_API_VERSION;
  if (!GRAPH_API_VERSION_PATTERN.test(graphApiVersion)) {
    throw new WhatsAppConfigError("WHATSAPP_GRAPH_API_VERSION must look like v23.0.");
  }
  return { accessToken, graphApiVersion };
}

/**
 * Whether the platform can send WhatsApp at all (a well-formed token is set). The portal only offers the consent box
 * when this AND the business's own settings are ready (WhatsApp fase 1, PR 3).
 */
export function isWhatsAppPlatformConfigured(env: Readonly<Record<string, string | undefined>>): boolean {
  try {
    return parseWhatsAppConfig(env) !== null;
  } catch {
    return false;
  }
}

/** Shortest token accepted in production. Meta's system-user tokens are far longer; anything this short is a mistake. */
export const MIN_PRODUCTION_ACCESS_TOKEN_LENGTH = 40;

const TOKEN_PLACEHOLDER_MARKERS: readonly string[] = ["placeholder", "change-me", "changeme", "change_me", "example", "your-token", "dev-local"];

/** Why a production start is refused; names the rule, never a value. */
export type WhatsAppStartupProblem = "INVALID_CONFIG" | "WEAK_TOKEN" | "MISSING_TOKEN";

export const WHATSAPP_STARTUP_MESSAGES: Readonly<Record<WhatsAppStartupProblem, string>> = {
  INVALID_CONFIG: "WhatsApp settings are invalid (see WHATSAPP_GRAPH_API_VERSION).",
  WEAK_TOKEN: `WHATSAPP_ACCESS_TOKEN is shorter than ${MIN_PRODUCTION_ACCESS_TOKEN_LENGTH} characters or looks like an example value.`,
  MISSING_TOKEN: "Some business has WhatsApp notices turned on but WHATSAPP_ACCESS_TOKEN is not set.",
};

/**
 * Production start guard of the WhatsApp settings (WhatsApp fase 1, PR 2; gate 4.3 approved by the founder on
 * 2026-10-04). Pure: the caller counts the active businesses with WhatsApp turned on.
 *
 * Outside production it always passes (development keeps working without a token: notices then go by email only).
 * In production it refuses to start when the settings are malformed, the token is short or a placeholder, or a
 * business has WhatsApp on while no token is set (its customers would silently get no WhatsApp notice).
 *
 * @returns the problem, or `null` when the process may start.
 */
export function checkWhatsAppStartup(
  env: Readonly<Record<string, string | undefined>>,
  enabledBusinessCount: number,
): WhatsAppStartupProblem | null {
  if (env.NODE_ENV !== "production") {
    return null;
  }
  let config: WhatsAppConfig | null;
  try {
    config = parseWhatsAppConfig(env);
  } catch {
    return "INVALID_CONFIG";
  }
  if (config === null) {
    return enabledBusinessCount > 0 ? "MISSING_TOKEN" : null;
  }
  const normalized = config.accessToken.toLowerCase();
  if (
    config.accessToken.length < MIN_PRODUCTION_ACCESS_TOKEN_LENGTH ||
    TOKEN_PLACEHOLDER_MARKERS.some((marker) => normalized.includes(marker))
  ) {
    return "WEAK_TOKEN";
  }
  return null;
}
