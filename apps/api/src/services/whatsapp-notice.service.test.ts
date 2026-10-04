import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CommunicationKind } from "@prisma/client";
import type { WhatsAppConfig } from "../config/whatsapp-config";
import type { CommunicationLogInput } from "../repositories/communication.repository";
import { QUEUE_FULL } from "../infrastructure/whatsapp/send-queue";
import type { SendTemplateInput, WhatsAppResult } from "../infrastructure/whatsapp/whatsapp-client";
import { createWhatsAppNoticeSender, type WhatsAppNoticeDeps, type WhatsAppNoticeInput } from "./whatsapp-notice.service";

const TOKEN = "EAAG-test-token-never-logged";
const CONFIG: WhatsAppConfig = { accessToken: TOKEN, graphApiVersion: "v23.0" };
const PHONE = "600123456";

function notice(overrides: Partial<WhatsAppNoticeInput> = {}): WhatsAppNoticeInput {
  return {
    tenant: { id: "t1", configJson: { whatsapp: { enabled: true, phoneNumberId: "1234567890", countryCode: "34" } } },
    customer: {
      id: "u1",
      phoneNumber: PHONE,
      anonymizedAt: null,
      whatsappOptInAt: new Date("2026-10-01T10:00:00Z"),
      whatsappOptOutAt: null,
    },
    bookingId: "b1",
    template: "bookingConfirmed",
    communicationKind: CommunicationKind.BOOKING_CONFIRMED,
    data: {
      customerName: "Lucía Martín",
      tenantName: "Estudio Olivo",
      serviceName: "Sesión completa",
      startTime: new Date("2026-10-08T08:30:00Z"),
      timezone: "Europe/Madrid",
      link: "https://example.com/estudio-olivo/reserva/abc",
    },
    ...overrides,
  };
}

function harness(options: { config?: WhatsAppConfig | null; result?: WhatsAppResult<string>; queueFull?: boolean; logFails?: boolean } = {}) {
  const sent: SendTemplateInput[] = [];
  const logged: CommunicationLogInput[] = [];
  const lines: string[] = [];
  const lanes: string[] = [];
  const deps: WhatsAppNoticeDeps = {
    config: options.config === undefined ? CONFIG : options.config,
    queue: {
      enqueue: async <T>(lane: string, task: () => Promise<T>) => {
        lanes.push(lane);
        return options.queueFull ? QUEUE_FULL : task();
      },
    },
    send: async (_config, input) => {
      sent.push(input);
      return options.result ?? { ok: true, value: "wamid.ABC" };
    },
    logCommunication: async (input) => {
      if (options.logFails) {
        throw new Error("db down");
      }
      logged.push(input);
    },
    logger: { log: (line: string) => lines.push(line), error: (line: string) => lines.push(line) },
  };
  return { sender: createWhatsAppNoticeSender(deps), sent, logged, lines, lanes };
}

describe("whatsapp notice sender", () => {
  it("sends the template to the international number through the business's lane and logs it in the CRM", async () => {
    const h = harness();
    assert.equal(await h.sender.send(notice()), "SENT");
    assert.deepEqual(h.lanes, ["1234567890"]);
    assert.equal(h.sent.length, 1);
    assert.equal(h.sent[0]?.to, "34600123456");
    assert.equal(h.sent[0]?.templateName, "reserva_confirmada");
    assert.equal(h.sent[0]?.bodyParameters[0], "Lucía");
    assert.deepEqual(h.logged, [
      { tenantId: "t1", userId: "u1", bookingId: "b1", kind: "BOOKING_CONFIRMED", status: "SENT", channel: "WHATSAPP", providerMessageId: "wamid.ABC" },
    ]);
  });

  it("skips without sending or logging when a condition is missing", async () => {
    const cases: [ReturnType<typeof harness>, WhatsAppNoticeInput, string][] = [
      [harness({ config: null }), notice(), "SKIPPED_NOT_CONFIGURED"],
      [harness(), notice({ tenant: { id: "t1", configJson: {} } }), "SKIPPED_TENANT_OFF"],
      [harness(), notice({ tenant: { id: "t1", configJson: { whatsapp: { enabled: true, phoneNumberId: null, countryCode: "34" } } } }), "SKIPPED_TENANT_OFF"],
      [harness(), notice({ customer: { ...notice().customer, whatsappOptInAt: null } }), "SKIPPED_NO_CONSENT"],
      [harness(), notice({ customer: { ...notice().customer, whatsappOptOutAt: new Date("2026-10-02T10:00:00Z") } }), "SKIPPED_NO_CONSENT"],
      [harness(), notice({ customer: { ...notice().customer, anonymizedAt: new Date() } }), "SKIPPED_ANONYMIZED"],
      [
        harness(),
        notice({ tenant: { id: "t1", configJson: { whatsapp: { enabled: true, phoneNumberId: "1234567890", countryCode: null } } } }),
        "SKIPPED_NO_RECIPIENT",
      ],
    ];
    for (const [h, input, expected] of cases) {
      assert.equal(await h.sender.send(input), expected);
      assert.equal(h.sent.length, 0, expected);
      assert.equal(h.logged.length, 0, expected);
    }
  });

  it("logs a failure with the masked number and Meta's code, never the token, number or name", async () => {
    const h = harness({ result: { ok: false, reason: "HTTP", httpStatus: 400, metaErrorCode: 131026 } });
    assert.equal(await h.sender.send(notice()), "FAILED");
    assert.equal(h.logged[0]?.status, "FAILED");
    assert.equal(h.logged[0]?.channel, "WHATSAPP");
    const output = h.lines.join("\n");
    assert.match(output, /metaErrorCode=131026/);
    assert.match(output, /phone=\+34600\*\*\*456/);
    assert.doesNotMatch(output, new RegExp(TOKEN));
    assert.doesNotMatch(output, /34600123456|600123456/);
    assert.doesNotMatch(output, /Lucía|Martín/);
  });

  it("counts a full queue as a failure", async () => {
    const h = harness({ queueFull: true });
    assert.equal(await h.sender.send(notice()), "FAILED");
    assert.equal(h.sent.length, 0);
    assert.equal(h.logged[0]?.status, "FAILED");
  });

  it("does not log in the CRM when the notice has no kind (rescheduled)", async () => {
    const h = harness();
    assert.equal(await h.sender.send(notice({ template: "bookingRescheduled", communicationKind: null })), "SENT");
    assert.equal(h.logged.length, 0);
  });

  it("never throws: a missing link or a failing CRM log is reported, not raised", async () => {
    const h = harness();
    const { link: _link, ...withoutLink } = notice().data;
    assert.equal(await h.sender.send(notice({ data: withoutLink })), "FAILED");
    assert.equal(h.sent.length, 0);

    const failingLog = harness({ logFails: true });
    assert.equal(await failingLog.sender.send(notice()), "SENT");
    assert.match(failingLog.lines.join("\n"), /could not record communication/);
  });

  it("sends the cancellation receipt without a link", async () => {
    const h = harness();
    const { link: _link, ...withoutLink } = notice().data;
    assert.equal(
      await h.sender.send(notice({ template: "customerCancellationReceipt", communicationKind: CommunicationKind.BOOKING_CANCELLED_BY_CUSTOMER, data: withoutLink })),
      "SENT",
    );
    assert.equal(h.sent[0]?.bodyParameters.length, 5);
  });
});
