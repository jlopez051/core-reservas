import assert from "node:assert/strict";
import { test } from "node:test";
import { renderBookingReminderEmail } from "./booking-reminder.template";

const base = {
  tenantName: "Estudio <Olivo>",
  serviceName: "Masaje",
  customerName: "Cliente Prueba",
  startTime: new Date("2026-10-06T08:30:00.000Z"),
  timezone: "Europe/Madrid",
  manageUrl: "https://reservas.test/estudio/reserva/abc",
  cancelDeadline: new Date("2026-10-05T08:30:00.000Z"),
};

test("subject and body name the tenant, the time in its zone and the cancel deadline", () => {
  const { subject, html } = renderBookingReminderEmail(base);
  assert.equal(subject, "Recordatorio: tu reserva en Estudio <Olivo>");
  assert.match(html, /6 de octubre de 2026 a las 10:30/);
  assert.match(html, /antes del lunes, 5 de octubre de 2026 a las 10:30/);
  assert.match(html, /href="https:\/\/reservas\.test\/estudio\/reserva\/abc"/);
  assert.ok(html.includes("Estudio &lt;Olivo&gt;") && !html.includes("Estudio <Olivo>"));
});

test("the 'Con' row appears only with a resource name", () => {
  assert.ok(!renderBookingReminderEmail(base).html.includes(">Con<"));
  assert.ok(renderBookingReminderEmail({ ...base, resourceName: "Nerea" }).html.includes(">Con<"));
});
