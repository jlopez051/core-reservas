import { test } from "node:test";
import assert from "node:assert/strict";
import { copy, PORTAL_COPY, UNSIGNED_COPY_KEYS, type PortalCopyKey } from "./public-copy";

const KEYS = Object.keys(PORTAL_COPY) as PortalCopyKey[];
const placeholdersOf = (text: string): string[] => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);

/** Every variable a template may use, per key (the ones the components actually pass). */
const ALLOWED_VARS = new Set([
  "tenantName",
  "n",
  "durationMin",
  "price",
  "weekday",
  "day",
  "month",
  "serviceName",
  "time",
  "phoneNumber",
  "email",
  "timezone", // Hito 13 M6, step2.timezoneNote (H5)
  "resourceName", // Hito 20a, summary.*.resource
  "when", // Hito 20a, summary.* (always the signed ticket.time.value* text)
  "controller", // Hito 22a, step3.privacy.basic (registered name or trade name of the business)
  "phone", // Hito 22a, manage.cancel.callUs (the business phone from its landing)
  "pageName", // Hito 23b, detail.meta.title (the service or the person the detail page is about)
  "index", // Hito 24c, gallery.open / gallery.counter (position of the photo, from 1)
  "total", // Hito 24c, gallery.open / gallery.counter (number of photos)
  "start", // Hito 25a, closure.notice.* (first closed day, "24 de diciembre")
  "end", // Hito 25a, closure.notice.* (last closed day)
  "label", // Hito 25a, closure.notice.labelled (the reason the business wrote)
  "notice", // Hito 25a, closure.notice.labelled (the dates sentence)
]);

test("every placeholder is a known variable and copy() fills all of them", () => {
  for (const key of KEYS) {
    for (const name of placeholdersOf(PORTAL_COPY[key])) {
      assert.ok(ALLOWED_VARS.has(name), `${key}: unknown placeholder {{${name}}}`);
    }
    const vars = Object.fromEntries([...ALLOWED_VARS].map((v) => [v, "X"]));
    assert.ok(!copy(key, vars).includes("{{"), `${key}: a placeholder survived interpolation`);
  }
});

test("copy() interpolates, and a missing variable becomes empty (never crashes the funnel)", () => {
  assert.equal(copy("header.progressLabel", { n: 2 }), "Paso 2 de 3");
  assert.equal(copy("step1.h1", { tenantName: "Acme" }), "Reserva en Acme con solo 2 datos: tu nombre y tu teléfono");
  assert.equal(copy("step1.closedNow.closed.title"), " hoy está cerrado.");
});

test("10b exact copy that must not drift", () => {
  assert.equal(copy("step3.email.label"), "Tu email (opcional)");
  assert.equal(copy("step3.email.hint", { tenantName: "Acme" }), "Te avisamos por aquí en cuanto Acme confirme o no pueda con tu horario.");
  assert.equal(copy("step3.email.error"), "Revisa tu email (por ejemplo, nombre@correo.com) o déjalo en blanco.");
  assert.equal(copy("step3.cta"), "Enviar solicitud de reserva");
  assert.equal(
    copy("step3.expectation", { tenantName: "Acme" }),
    "Al enviarla, tu horario queda solicitado. Acme la confirmará después de revisarla.",
  );
  assert.equal(copy("step4.badge"), "Pendiente de confirmación");
  assert.equal(copy("step4.h2"), "¡Solicitud enviada!");
  assert.equal(copy("step2.dayLabel", { weekday: "viernes", day: 18, month: "septiembre" }), "Hoy, viernes 18 de septiembre");
  assert.equal(copy("step2.back"), "Cambiar servicio");
});

test("the TODAY-specific strings still say 'hoy' (Hito 13 M6: step1.subtitle/step2.h2 moved to the 'con selector' variant and no longer do - the portal now books more than just today)", () => {
  for (const key of ["step2.dayLabel", "step2.empty.noFit.title", "step2.empty.pastLast.title", "step4.body", "ticket.time.value"] as const) {
    assert.match(PORTAL_COPY[key].toLowerCase(), /hoy/, `${key} must say "hoy"`);
  }
  // And their day-selector siblings must NOT invent "hoy" for a day that isn't today.
  for (const key of ["step1.subtitle", "step2.h2", "step2.dayLabel.future", "step2.empty.noFit.future.title", "step2.empty.closed.future.title", "ticket.time.value.futureDate", "step4.body.futureDate"] as const) {
    assert.doesNotMatch(PORTAL_COPY[key].toLowerCase(), /\bhoy\b/, `${key} must not say "hoy"`);
  }
});

test("lexical discipline (08c): nothing that claims the booking is made or confirmed before the Operator acts", () => {
  const forbidden = [/reservar ahora/i, /confirmar reserva/i, /reserva confirmada/i, /reserva realizada/i, /¡reservado!/i, /disponible ahora/i, /quedan \d/i, /últimos? huecos?/i];
  for (const key of KEYS) {
    for (const re of forbidden) {
      assert.ok(!re.test(PORTAL_COPY[key]), `${key} matches ${re}`);
    }
  }
});

test("'confirm-' words only ever have the business (or the future) as subject, never the customer or the portal", () => {
  const allowed = new Set<PortalCopyKey>([
    "step1.subtitle", // "Te confirmamos en cuanto lo revisemos" (business, 10b)
    "step3.phone.hint", // "si el negocio necesita confirmar algo contigo"
    "step3.email.hint", // "en cuanto {{tenantName}} confirme"
    "step3.expectation", // "{{tenantName}} la confirmará"
    "step4.badge", // "Pendiente de confirmación"
    "step4.contact", // "en cuanto quede confirmada"
    "manage.status.PENDING", // Hito 22a, "Pendiente de confirmación" (same as step4.badge)
    "manage.status.CONFIRMED", // Hito 22a, "Confirmada": shown only once the business really confirmed it
    "manage.reschedule.note", // Hito 26d, "hasta que {{tenantName}} la confirme" (business)
    "manage.reschedule.done", // Hito 26d, "{{tenantName}} te la confirmará" (business)
  ]);
  for (const key of KEYS) {
    if (/confirm/i.test(PORTAL_COPY[key])) {
      assert.ok(allowed.has(key), `${key} uses 'confirm-' and is not in the reviewed list`);
    }
  }
});

test("'libre' (a claim of availability) only in the two signed honesty sentences", () => {
  for (const key of KEYS) {
    if (/\blibre\b/i.test(PORTAL_COPY[key])) {
      assert.ok(key === "step2.subtitle" || key === "step2.honestyNote", `${key} says 'libre'`);
    }
  }
});

test("agnostic terminology and no platform name in any customer-facing string", () => {
  const banned = [/\bpacientes?\b/i, /\bcortes?\b/i, /\bdoctor(a)?\b/i, /\bmesas?\b/i, /\bcitas?\b/i, /\bprofesional(es)?\b/i, /\bsalas?\b/i, /core reservas/i];
  for (const key of KEYS) {
    for (const re of banned) {
      assert.ok(!re.test(PORTAL_COPY[key]), `${key} matches ${re}`);
    }
  }
});

test("the 'solo 2 datos' promise: the name and phone labels are not marked optional, only the email is", () => {
  assert.ok(!/opcional/i.test(copy("step3.name.label")));
  assert.ok(!/opcional/i.test(copy("step3.phone.label")));
  assert.match(copy("step3.email.label"), /\(opcional\)/);
});

test("UNSIGNED_COPY_KEYS are real keys, unique, and are what's left of Hito 13 M6's working text after Hito 14's sign-off", () => {
  assert.equal(new Set(UNSIGNED_COPY_KEYS).size, UNSIGNED_COPY_KEYS.length);
  for (const key of UNSIGNED_COPY_KEYS) {
    assert.ok(key in PORTAL_COPY, `${key} is not in the dictionary`);
  }
  for (const key of ["step1.closedNow.pastLast.body", "step1.closedNow.closed.body"] as const) {
    assert.ok((UNSIGNED_COPY_KEYS as readonly string[]).includes(key), `${key} must be marked SIN FIRMA DE MARKETING`);
  }
  assert.equal(PORTAL_COPY["ticket.title"], "Tu solicitud");
});

test("docs/hitos/14d_copy_signoff_followup.md's 4 keys are SIGNED (Hito 14): no longer in UNSIGNED_COPY_KEYS", () => {
  for (const key of [
    "step2.dayLabel.future",
    "step2.empty.noFit.future.title",
    "step2.empty.closed.future.title",
    "step2.timezoneNote",
  ] as const) {
    assert.ok(!(UNSIGNED_COPY_KEYS as readonly string[]).includes(key), `${key} should be signed now (Hito 14) - remove it from UNSIGNED_COPY_KEYS`);
  }
  // step2.dayLabel.future / .noFit.future.title / .closed.future.title: approved verbatim
  // (mechanical substitution of an already-signed pattern), text unchanged from M6.
  assert.equal(PORTAL_COPY["step2.dayLabel.future"], "{{weekday}} {{day}} de {{month}}");
  assert.equal(PORTAL_COPY["step2.empty.noFit.future.title"], "No hay horarios suficientes para este servicio el {{weekday}} {{day}} de {{month}}.");
  assert.equal(PORTAL_COPY["step2.empty.closed.future.title"], "{{tenantName}} no abre el {{weekday}} {{day}} de {{month}}.");
  // step2.timezoneNote: rewritten by Hito 14 to name the device/business contrast explicitly.
  assert.equal(PORTAL_COPY["step2.timezoneNote"], "Estas horas son las de {{tenantName}} (zona horaria: {{timezone}}), no las de tu dispositivo.");
  assert.equal(
    copy("step2.timezoneNote", { tenantName: "Acme", timezone: "Europe/Madrid" }),
    "Estas horas son las de Acme (zona horaria: Europe/Madrid), no las de tu dispositivo.",
  );
});

test("docs/hitos/13b_copy_signoff.md's 9 keys are SIGNED (13b): no longer in UNSIGNED_COPY_KEYS, and their M5 text is unchanged", () => {
  for (const key of [
    "ticket.title",
    "ticket.service",
    "ticket.time",
    "ticket.contact",
    "ticket.time.value",
    "ticket.change.time.aria",
    "step2.group.morning",
    "step2.group.afternoon",
    "step2.loadError.title",
  ] as const) {
    assert.ok(!(UNSIGNED_COPY_KEYS as readonly string[]).includes(key), `${key} should be signed now (13b) - remove it from UNSIGNED_COPY_KEYS`);
  }
  assert.equal(PORTAL_COPY["ticket.service"], "Servicio");
  assert.equal(PORTAL_COPY["ticket.time"], "Horario");
  assert.equal(PORTAL_COPY["ticket.contact"], "Contacto");
  assert.equal(PORTAL_COPY["ticket.change.time.aria"], "Cambiar horario");
  assert.equal(PORTAL_COPY["step2.group.morning"], "Mañana");
  assert.equal(PORTAL_COPY["step2.group.afternoon"], "Tarde");
  assert.equal(PORTAL_COPY["ticket.time.value"], "hoy a las {{time}}");
  assert.equal(PORTAL_COPY["step2.loadError.title"], "No hemos podido cargar las opciones de {{tenantName}}.");
});

test("Hito 13 M6 'futureDate' variants: SIGNED, exact text from 13b (ticket.time.value.futureDate) / a 10b-authorized substitution (step4.body.futureDate)", () => {
  assert.equal(PORTAL_COPY["ticket.time.value.futureDate"], "el {{weekday}} {{day}} de {{month}} a las {{time}}");
  assert.equal(
    copy("ticket.time.value.futureDate", { weekday: "lunes", day: 5, month: "octubre", time: "10:00" }),
    "el lunes 5 de octubre a las 10:00", // exact example from 13b section 1.1
  );
  assert.equal(
    copy("step4.body.futureDate", { tenantName: "Acme", serviceName: "Corte", weekday: "lunes", day: 5, month: "octubre", time: "10:00" }),
    "Acme ha recibido tu solicitud para Corte el lunes 5 de octubre a las 10:00.",
  );
  // Same tenantName/serviceName/time substitution as the "hoy" variant - only the day fragment differs.
  assert.equal(
    copy("step4.body", { tenantName: "Acme", serviceName: "Corte", time: "10:00" }),
    "Acme ha recibido tu solicitud para Corte hoy a las 10:00.",
  );
});

test("step2.h2 and step1.subtitle moved to 10b's 'con selector' variants, verbatim", () => {
  assert.equal(copy("step2.h2"), "Elige el día y el horario");
  assert.equal(copy("step1.subtitle"), "Elige tu servicio y tu horario. Te confirmamos en cuanto lo revisemos.");
});
