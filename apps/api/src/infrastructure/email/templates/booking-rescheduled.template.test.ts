import assert from "node:assert/strict";
import { test } from "node:test";
import { renderBookingRescheduledEmail } from "./booking-rescheduled.template";
import { renderBookingRescheduledByCustomerEmail } from "./booking-rescheduled-by-customer.template";

const base = {
  tenantName: "Estudio <Olivo>",
  serviceName: "Masaje",
  customerName: "Cliente Prueba",
  previousStartTime: new Date("2026-10-06T08:30:00.000Z"),
  startTime: new Date("2026-10-07T15:00:00.000Z"),
  timezone: "Europe/Madrid",
};

test("customer email: old time struck through, new time, new link, tenant escaped", () => {
  const { subject, html } = renderBookingRescheduledEmail({ ...base, manageUrl: "https://reservas.test/estudio/reserva/abc" });
  assert.equal(subject, "Tu reserva en Estudio <Olivo> ha cambiado de hora");
  assert.match(html, /line-through;">martes, 6 de octubre de 2026 a las 10:30/);
  assert.match(html, /7 de octubre de 2026 a las 17:00/);
  assert.match(html, /href="https:\/\/reservas\.test\/estudio\/reserva\/abc"/);
  assert.ok(html.includes("Estudio &lt;Olivo&gt;") && !html.includes("Estudio <Olivo>"));
  assert.ok(!renderBookingRescheduledEmail({ ...base, manageUrl: "x" }).html.includes(">Con<"));
});

test("business email: both times, the customer and a pending call to action", () => {
  const { subject, html } = renderBookingRescheduledByCustomerEmail({ ...base, platformName: "Core" });
  assert.equal(subject, "Cambio de hora pendiente de confirmar — Masaje");
  assert.match(html, /6 de octubre de 2026 a las 10:30/);
  assert.match(html, /7 de octubre de 2026 a las 17:00/);
  assert.match(html, /Cliente Prueba/);
  assert.match(html, /confírmala o recházala/);
});
