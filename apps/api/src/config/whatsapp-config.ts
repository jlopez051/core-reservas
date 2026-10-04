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
