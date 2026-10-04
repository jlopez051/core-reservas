import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createTemplate, findTemplatesByName, sendTemplateMessage, templateCreationBody, type FetchLike } from "./whatsapp-client";
import { WHATSAPP_TEMPLATES } from "./whatsapp-templates";

const CONFIG = { accessToken: "secret-token-value", graphApiVersion: "v23.0" };

interface Call {
  url: string;
  init: RequestInit;
}

function fakeFetch(status: number, json: unknown, calls: Call[] = []): FetchLike {
  return async (url, init) => {
    calls.push({ url, init });
    return new Response(json === undefined ? "not json" : JSON.stringify(json), { status });
  };
}

const SEND_INPUT = {
  phoneNumberId: "1234567890",
  to: "34600111222",
  templateName: "reserva_confirmada",
  bodyParameters: ["Lucía", "Estudio Olivo", "Sesión", "jueves, 8 de octubre", "10:30", "https://x/y"],
};

describe("sendTemplateMessage", () => {
  it("posts a template message and returns Meta's message id", async () => {
    const calls: Call[] = [];
    const result = await sendTemplateMessage(CONFIG, SEND_INPUT, fakeFetch(200, { messages: [{ id: "wamid.ABC" }] }, calls));
    assert.deepEqual(result, { ok: true, value: "wamid.ABC" });
    assert.equal(calls[0]?.url, "https://graph.facebook.com/v23.0/1234567890/messages");
    assert.equal(calls[0]?.init.method, "POST");
    assert.deepEqual(calls[0]?.init.headers, { Authorization: "Bearer secret-token-value", "Content-Type": "application/json" });
    const body = JSON.parse(String(calls[0]?.init.body));
    assert.equal(body.to, "34600111222");
    assert.equal(body.template.name, "reserva_confirmada");
    assert.deepEqual(body.template.language, { code: "es" });
    assert.equal(body.template.components[0].parameters.length, 6);
    assert.deepEqual(body.template.components[0].parameters[0], { type: "text", text: "Lucía" });
  });

  it("returns the HTTP status and Meta's error code, never the body or the token", async () => {
    const result = await sendTemplateMessage(
      CONFIG,
      SEND_INPUT,
      fakeFetch(400, { error: { code: 131026, message: "Message undeliverable to +34600111222" } }),
    );
    assert.deepEqual(result, { ok: false, reason: "HTTP", httpStatus: 400, metaErrorCode: 131026 });
    assert.doesNotMatch(JSON.stringify(result), /secret-token-value|34600111222/);
  });

  it("handles a non-JSON error answer", async () => {
    assert.deepEqual(await sendTemplateMessage(CONFIG, SEND_INPUT, fakeFetch(502, undefined)), { ok: false, reason: "HTTP", httpStatus: 502 });
  });

  it("maps a network failure without throwing", async () => {
    const failing: FetchLike = async () => {
      throw new Error("ECONNRESET secret-token-value");
    };
    assert.deepEqual(await sendTemplateMessage(CONFIG, SEND_INPUT, failing), { ok: false, reason: "NETWORK" });
  });

  it("flags a 2xx answer without a message id", async () => {
    assert.deepEqual(await sendTemplateMessage(CONFIG, SEND_INPUT, fakeFetch(200, { messages: [] })), { ok: false, reason: "INVALID_RESPONSE" });
  });

  it("encodes the phone number id in the path", async () => {
    const calls: Call[] = [];
    await sendTemplateMessage(CONFIG, { ...SEND_INPUT, phoneNumberId: "12/../x" }, fakeFetch(200, { messages: [{ id: "w" }] }, calls));
    assert.equal(calls[0]?.url, "https://graph.facebook.com/v23.0/12%2F..%2Fx/messages");
  });
});

describe("templates", () => {
  it("lists templates by name", async () => {
    const calls: Call[] = [];
    const result = await findTemplatesByName(
      CONFIG,
      "999",
      "reserva_confirmada",
      fakeFetch(200, { data: [{ name: "reserva_confirmada", language: "es", status: "APPROVED", id: "1" }, { bogus: true }] }, calls),
    );
    assert.deepEqual(result, { ok: true, value: [{ name: "reserva_confirmada", language: "es", status: "APPROVED" }] });
    assert.equal(calls[0]?.init.method, "GET");
    assert.equal(calls[0]?.init.body, undefined);
    assert.match(calls[0]?.url ?? "", /\/v23\.0\/999\/message_templates\?name=reserva_confirmada&fields=name,language,status$/);
  });

  it("builds the creation body Meta expects", () => {
    const definition = WHATSAPP_TEMPLATES.bookingReminder;
    assert.deepEqual(templateCreationBody(definition), {
      name: "recordatorio_reserva",
      language: "es",
      category: "UTILITY",
      components: [{ type: "BODY", text: definition.body, example: { body_text: [definition.example] } }],
    });
  });

  it("creates a template and returns its review status", async () => {
    const result = await createTemplate(CONFIG, "999", WHATSAPP_TEMPLATES.bookingConfirmed, fakeFetch(200, { id: "1", status: "PENDING", category: "UTILITY" }));
    assert.deepEqual(result, { ok: true, value: "PENDING" });
  });
});
