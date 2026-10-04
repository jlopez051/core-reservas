import type { WhatsAppConfig } from "../../config/whatsapp-config";
import { WHATSAPP_TEMPLATE_LANGUAGE, type WhatsAppTemplateDefinition } from "./whatsapp-templates";

/**
 * The only module that talks to Meta's WhatsApp Cloud API (WhatsApp fase 1), through the Graph API with `fetch`: no
 * SDK, no new dependency. The access token goes only in the `Authorization` header; it is never logged and never part
 * of a result or an error message. Results carry Meta's numeric error code at most, never the response body (it can
 * echo the recipient's number).
 *
 * `fetchImpl` is injectable for the tests; production uses the global `fetch`.
 */

const GRAPH_BASE_URL = "https://graph.facebook.com";
const REQUEST_TIMEOUT_MS = 15_000;

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/** Outcome of a Graph API call; never throws for an HTTP, network or timeout failure. */
export type WhatsAppResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      /** `NETWORK` (no answer or timeout), `HTTP` (non-2xx) or `INVALID_RESPONSE` (2xx without the expected data). */
      reason: "NETWORK" | "HTTP" | "INVALID_RESPONSE";
      httpStatus?: number;
      /** `error.code` of Meta's answer, e.g. `131026` (recipient cannot receive) or `132001` (template missing). */
      metaErrorCode?: number;
    };

export interface SendTemplateInput {
  /** Meta's id of the sending number (`Tenant.configJson.whatsapp.phoneNumberId`). */
  phoneNumberId: string;
  /** Recipient, digits only with country code (`validation/whatsapp.rules.ts#toWhatsAppRecipient`). */
  to: string;
  templateName: string;
  /** Body parameters, in order, already made safe (`whatsapp-templates.ts#buildTemplateParameters`). */
  bodyParameters: readonly string[];
}

/** A template as Meta lists it. */
export interface RemoteTemplate {
  name: string;
  language: string;
  /** `APPROVED`, `PENDING`, `REJECTED`, `PAUSED`... */
  status: string;
}

/**
 * Sends one template message.
 *
 * @returns the WhatsApp message id (`wamid...`) when Meta accepted it. Accepted is not delivered: delivery statuses
 *   arrive through a webhook (fase 1b).
 */
export async function sendTemplateMessage(
  config: WhatsAppConfig,
  input: SendTemplateInput,
  fetchImpl: FetchLike = fetch,
): Promise<WhatsAppResult<string>> {
  const body = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: input.to,
    type: "template",
    template: {
      name: input.templateName,
      language: { code: WHATSAPP_TEMPLATE_LANGUAGE },
      components: [
        {
          type: "body",
          parameters: input.bodyParameters.map((text) => ({ type: "text", text })),
        },
      ],
    },
  };
  const result = await graphRequest(config, "POST", `/${encodeURIComponent(input.phoneNumberId)}/messages`, body, fetchImpl);
  if (!result.ok) {
    return result;
  }
  const messageId = readMessageId(result.value);
  return messageId === null ? { ok: false, reason: "INVALID_RESPONSE" } : { ok: true, value: messageId };
}

/** Lists the templates of a WhatsApp Business account named `name` (any language). */
export async function findTemplatesByName(
  config: WhatsAppConfig,
  businessAccountId: string,
  name: string,
  fetchImpl: FetchLike = fetch,
): Promise<WhatsAppResult<RemoteTemplate[]>> {
  const path = `/${encodeURIComponent(businessAccountId)}/message_templates?name=${encodeURIComponent(name)}&fields=name,language,status`;
  const result = await graphRequest(config, "GET", path, undefined, fetchImpl);
  if (!result.ok) {
    return result;
  }
  const templates = readTemplateList(result.value);
  return templates === null ? { ok: false, reason: "INVALID_RESPONSE" } : { ok: true, value: templates };
}

/** Body Meta expects to create `definition` (exported for the dry run of the registration script). */
export function templateCreationBody(definition: WhatsAppTemplateDefinition): Record<string, unknown> {
  return {
    name: definition.name,
    language: WHATSAPP_TEMPLATE_LANGUAGE,
    category: definition.category,
    components: [
      {
        type: "BODY",
        text: definition.body,
        example: { body_text: [definition.example] },
      },
    ],
  };
}

/**
 * Submits a template for Meta's review.
 *
 * @returns the status Meta gave it (`PENDING`, `APPROVED` or `REJECTED`).
 */
export async function createTemplate(
  config: WhatsAppConfig,
  businessAccountId: string,
  definition: WhatsAppTemplateDefinition,
  fetchImpl: FetchLike = fetch,
): Promise<WhatsAppResult<string>> {
  const path = `/${encodeURIComponent(businessAccountId)}/message_templates`;
  const result = await graphRequest(config, "POST", path, templateCreationBody(definition), fetchImpl);
  if (!result.ok) {
    return result;
  }
  const status = readStringField(result.value, "status");
  return status === null ? { ok: false, reason: "INVALID_RESPONSE" } : { ok: true, value: status };
}

async function graphRequest(
  config: WhatsAppConfig,
  method: "GET" | "POST",
  path: string,
  body: unknown,
  fetchImpl: FetchLike,
): Promise<WhatsAppResult<unknown>> {
  let response: Response;
  try {
    response = await fetchImpl(`${GRAPH_BASE_URL}/${config.graphApiVersion}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, reason: "NETWORK" };
  }

  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }

  if (!response.ok) {
    const metaErrorCode = readMetaErrorCode(json);
    return { ok: false, reason: "HTTP", httpStatus: response.status, ...(metaErrorCode !== null ? { metaErrorCode } : {}) };
  }
  return { ok: true, value: json };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function readStringField(value: unknown, field: string): string | null {
  const record = asRecord(value);
  const fieldValue = record?.[field];
  return typeof fieldValue === "string" && fieldValue.length > 0 ? fieldValue : null;
}

function readMetaErrorCode(json: unknown): number | null {
  const code = asRecord(asRecord(json)?.error)?.code;
  return typeof code === "number" && Number.isInteger(code) ? code : null;
}

function readMessageId(json: unknown): string | null {
  const messages = asRecord(json)?.messages;
  if (!Array.isArray(messages)) {
    return null;
  }
  return readStringField(messages[0], "id");
}

function readTemplateList(json: unknown): RemoteTemplate[] | null {
  const data = asRecord(json)?.data;
  if (!Array.isArray(data)) {
    return null;
  }
  const templates: RemoteTemplate[] = [];
  for (const item of data) {
    const name = readStringField(item, "name");
    const language = readStringField(item, "language");
    const status = readStringField(item, "status");
    if (name !== null && language !== null && status !== null) {
      templates.push({ name, language, status });
    }
  }
  return templates;
}
