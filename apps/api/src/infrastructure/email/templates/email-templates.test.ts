import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatBookingStartTime, toSingleLineText } from "../format-email";
import { renderBookingCancelledEmail } from "./booking-cancelled.template";
import { renderBookingCancelledAfterConfirmedEmail } from "./booking-cancelled-after-confirmed.template";
import { renderBookingConfirmedEmail } from "./booking-confirmed.template";
import { renderBookingCancelledByCustomerEmail } from "./booking-cancelled-by-customer.template";
import { renderCustomerCancellationReceiptEmail } from "./customer-cancellation-receipt.template";
import { renderNewBookingPendingEmail } from "./new-booking-pending.template";

/** 2026-09-18 08:30:00 UTC = 10:30 in Europe/Madrid (CEST, UTC+2). */
const START = new Date("2026-09-18T08:30:00.000Z");
const TENANT = "Barbería Juan";

const customerData = {
  tenantName: TENANT,
  serviceName: "Servicio de prueba",
  customerName: "Cliente Prueba",
  startTime: START,
  timezone: "Europe/Madrid",
};

/** Something like `Europe/Madrid`, `America/Argentina/Buenos_Aires`, `Etc/UTC`. */
const IANA_LIKE = /\b(?:Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific|Etc)\/[A-Za-z_]+/;

describe("formatBookingStartTime", () => {
  it("renders '<fecha> a las <hora>' in the tenant's zone, with no zone identifier", () => {
    const out = formatBookingStartTime(START, "Europe/Madrid");
    assert.match(out, /18 de septiembre de 2026 a las 10:30$/);
    assert.ok(!out.includes("Madrid") && !out.includes("Europe") && !IANA_LIKE.test(out) && !out.includes("("));
  });

  it("uses the tenant's clock, not the server's", () => {
    assert.match(formatBookingStartTime(START, "America/Los_Angeles"), /18 de septiembre de 2026 a las 1:30$/);
  });

  it("falls back to ISO (still without an IANA id) when the zone is invalid", () => {
    assert.equal(formatBookingStartTime(START, "Not/AZone"), "2026-09-18T08:30:00.000Z");
  });
});

describe("toSingleLineText", () => {
  it("removes line breaks and control characters", () => {
    assert.equal(toSingleLineText("A\r\nBcc: x\u{2028}y\u{0}z"), "A Bcc: x y z");
  });
});

describe("booking-confirmed (customer email)", () => {
  const { subject, html } = renderBookingConfirmedEmail({ ...customerData, resourceName: "Sala 1" });

  it("carries the tenant name in subject, header, heading and footer", () => {
    assert.equal(subject, `Confirmado: tu reserva en ${TENANT}`);
    assert.ok(html.includes(`letter-spacing:0.2px;">${TENANT}</span>`), "header");
    assert.ok(html.includes(`Este es un aviso automático de ${TENANT}. No respondas a este email.`), "footer");
    assert.ok(html.includes(`Confirmado: tu reserva en ${TENANT}</h1>`), "h1");
  });

  it("has no platform brand and no IANA zone id", () => {
    assert.ok(!html.includes("Core Reservas"));
    assert.ok(!html.includes("Europe/Madrid"));
    assert.ok(!IANA_LIKE.test(html));
    assert.ok(!html.includes("(Europe"));
  });

  it("shows the readable local date and time", () => {
    assert.match(html, /18 de septiembre de 2026 a las 10:30/);
  });

  it("keeps the approved copy and the conditional 'Con' row", () => {
    assert.ok(html.includes("No tienes que hacer nada más. Te esperamos."));
    assert.ok(html.includes("Recuerda: se paga en el negocio, no aquí."));
    assert.ok(html.includes("Sala 1"));
    assert.ok(!renderBookingConfirmedEmail(customerData).html.includes(">Con<"));
  });

  it("shows the manage link only when given, escaped (Hito 22a)", () => {
    assert.ok(!html.includes("Consulta o cancela"));
    const out = renderBookingConfirmedEmail({ ...customerData, manageUrl: "https://x.test/s/reserva/a.1.b?q=1&r=2" });
    assert.ok(out.html.includes('href="https://x.test/s/reserva/a.1.b?q=1&amp;r=2"'));
    assert.ok(out.html.includes("Consulta o cancela tu reserva"));
  });

  it("escapes HTML in the tenant name (body, title, footer) and keeps the subject single-line", () => {
    const out = renderBookingConfirmedEmail({ ...customerData, tenantName: '<img src=x onerror=alert(1)>"&\r\nBcc: x' });
    assert.ok(!out.html.includes("<img"));
    assert.ok(out.html.includes("&lt;img src=x onerror=alert(1)&gt;&quot;&amp;"));
    assert.ok(!/[\r\n]/.test(out.subject));
    assert.ok(!out.html.includes("<title><"), "title must not start raw markup");
  });
});

describe("booking-cancelled (customer email)", () => {
  const portalUrl = "https://portal.example/barberia-juan?utm_source=email";
  const { subject, html } = renderBookingCancelledEmail({ ...customerData, portalUrl });

  it("carries the tenant name in subject, header and footer", () => {
    assert.equal(subject, `No hemos podido confirmar tu solicitud en ${TENANT}`);
    assert.ok(html.includes(`letter-spacing:0.2px;">${TENANT}</span>`));
    assert.ok(html.includes(`Este es un aviso automático de ${TENANT}. No respondas a este email.`));
    assert.ok(html.includes(`Buscar otro horario en ${TENANT}</a>`));
  });

  it("has no platform brand, no unsupported time claim and no IANA zone id", () => {
    assert.ok(!html.includes("Core Reservas"));
    assert.ok(!/menos de un minuto/i.test(html));
    assert.ok(!/un minuto/i.test(html));
    assert.ok(!html.includes("Europe/Madrid"));
    assert.ok(!IANA_LIKE.test(html));
  });

  it("keeps the CTA link, the summary and the neutral (non-red) button", () => {
    assert.ok(html.includes(`href="${portalUrl}"`));
    assert.match(html, /18 de septiembre de 2026 a las 10:30/);
    assert.ok(html.includes("solo necesitas tu nombre y tu teléfono"));
    assert.ok(!/#(?:dc2626|ef4444|b91c1c)/i.test(html));
  });

  it("escapes the tenant name", () => {
    const out = renderBookingCancelledEmail({ ...customerData, tenantName: "<b>x</b>", portalUrl });
    assert.ok(!out.html.includes("<b>x</b>"));
  });
});

describe("booking-cancelled-after-confirmed (customer email, Hito 13)", () => {
  const portalUrl = "https://portal.example/barberia-juan?utm_source=email";
  const { subject, html } = renderBookingCancelledAfterConfirmedEmail({ ...customerData, portalUrl });

  it("carries the tenant name in subject, header and footer", () => {
    assert.equal(subject, `Tu cita en ${TENANT} ha sido cancelada`);
    assert.ok(html.includes(`letter-spacing:0.2px;">${TENANT}</span>`), "header");
    assert.ok(html.includes(`Este es un aviso automático de ${TENANT}. No respondas a este email.`), "footer");
    assert.ok(html.includes(`Tu cita en ${TENANT} ha sido cancelada</h1>`), "h1");
    assert.ok(html.includes(`Buscar otro horario en ${TENANT}</a>`));
  });

  it("NEVER uses the PENDING-rejection copy ('booking-cancelled' scenario is a different one)", () => {
    assert.ok(!html.includes("No hemos podido confirmar"));
    assert.ok(!subject.includes("No hemos podido confirmar"));
    assert.ok(!html.includes("no tiene disponibilidad para ese horario"));
    assert.ok(!html.includes("Esto no significa que hayas hecho nada mal"));
  });

  it("has no platform brand and no IANA zone id", () => {
    assert.ok(!html.includes("Core Reservas"));
    assert.ok(!html.includes("Europe/Madrid"));
    assert.ok(!IANA_LIKE.test(html));
  });

  it("shows the readable local date and time, the CTA link and a neutral (non-red) button", () => {
    assert.match(html, /18 de septiembre de 2026 a las 10:30/);
    assert.ok(html.includes(`href="${portalUrl}"`));
    assert.ok(!/#(?:dc2626|ef4444|b91c1c)/i.test(html));
  });

  it("does not blame the customer or invent a reason", () => {
    assert.ok(!/culpa|tu error|cancelaste/i.test(html));
  });

  it("escapes HTML in the tenant name (body, title, footer) and keeps the subject single-line", () => {
    const out = renderBookingCancelledAfterConfirmedEmail({
      ...customerData,
      tenantName: '<img src=x onerror=alert(1)>"&\r\nBcc: x',
      portalUrl,
    });
    assert.ok(!out.html.includes("<img"));
    assert.ok(out.html.includes("&lt;img src=x onerror=alert(1)&gt;&quot;&amp;"));
    assert.ok(!/[\r\n]/.test(out.subject));
    assert.ok(!out.html.includes("<title><"), "title must not start raw markup");
  });
});

describe("new-booking-pending (Operator email)", () => {
  it("keeps the platform brand, taken from the platformName input", () => {
    const { html } = renderNewBookingPendingEmail({ ...customerData, platformName: "Acme Reservas" });
    assert.ok(html.includes('letter-spacing:0.2px;">Acme Reservas</span>'));
    assert.ok(html.includes("Este es un aviso automático de Acme Reservas."));
    assert.ok(!html.includes("Core Reservas"));
  });

  it("shows the readable date without an IANA id and escapes the platform name", () => {
    const { html } = renderNewBookingPendingEmail({ ...customerData, platformName: "<i>P</i>" });
    assert.match(html, /18 de septiembre de 2026 a las 10:30/);
    assert.ok(!html.includes("Europe/Madrid"));
    assert.ok(!html.includes("<i>P</i>"));
  });
});

describe("booking-cancelled-by-customer (Operator email, Hito 22a)", () => {
  it("names the service in the subject, keeps the platform brand and the readable date", () => {
    const { subject, html } = renderBookingCancelledByCustomerEmail({ ...customerData, platformName: "Acme Reservas" });
    assert.ok(subject.includes("Servicio de prueba"));
    assert.ok(html.includes("Acme Reservas"));
    assert.match(html, /18 de septiembre de 2026 a las 10:30/);
    assert.ok(!IANA_LIKE.test(html));
  });

  it("escapes the customer name", () => {
    const { html } = renderBookingCancelledByCustomerEmail({ ...customerData, customerName: "<b>X</b>", platformName: "P" });
    assert.ok(!html.includes("<b>X</b>"));
  });
});

describe("customer-cancellation-receipt (customer email, Hito 22a)", () => {
  const { subject, html } = renderCustomerCancellationReceiptEmail({ ...customerData, portalUrl: "https://x.test/s/reservar?a=1&b=2" });

  it("carries the tenant name, never the platform brand or an IANA id", () => {
    assert.equal(subject, `Has cancelado tu reserva en ${TENANT}`);
    assert.ok(html.includes(`Este es un aviso automático de ${TENANT}.`));
    assert.ok(!html.includes("Core Reservas"));
    assert.ok(!IANA_LIKE.test(html));
  });

  it("shows the readable date, says the business knows and never claims 'confirmado'", () => {
    assert.match(html, /18 de septiembre de 2026 a las 10:30/);
    assert.ok(html.includes("ya está avisado"));
    assert.ok(!/confirmad/i.test(html));
    assert.ok(html.includes('href="https://x.test/s/reservar?a=1&amp;b=2"'));
  });

  it("escapes the tenant name and keeps the subject single-line", () => {
    const out = renderCustomerCancellationReceiptEmail({ ...customerData, tenantName: "<i>x</i>\r\nBcc: y", portalUrl: "https://x.test" });
    assert.ok(!out.html.includes("<i>x</i>"));
    assert.ok(!/[\r\n]/.test(out.subject));
  });
});
