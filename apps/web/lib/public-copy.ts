/**
 * Single dictionary of the public portal's copy (Hito 12 M5; `10b` T3 / section 4 /
 * non-negotiable 14, `10a` section 8.1): no user-facing string is written inside a
 * component. Keys are STABLE (they are the ones of `docs/hitos/10b_portal_redesign_marketing.md`
 * section 4, so a per-tenant override can be added later without touching components -
 * that override would need founder approval, gate 4.4: NOT built here).
 *
 * Booking-submission errors are NOT here: they live in `lib/booking-error-copy.ts`
 * (keyed by `error.code`, never by the backend message) and are unchanged.
 *
 * Placeholders are `{{name}}` and are filled by {@link copy}. Lexical discipline
 * (`08c`): "solicitar/solicitud" before sending; "confirmar" only ever with the
 * business as subject; never "libre"/"disponible ahora"/"quedan N" as a claim;
 * agnostic vocabulary (no niche words); nothing that names the platform.
 *
 * SIGN-OFF STATUS: every key is verbatim from `10b` section 4 (or an existing string
 * that this milestone did not change) EXCEPT the ones listed in
 * {@link UNSIGNED_COPY_KEYS}: written by Design (`10a` 3.4) or by Developers because
 * `10b` has no text for them. They ship marked "SIN FIRMA DE MARKETING" until
 * Marketing reviews them.
 *
 * Hito 13 M6 (`docs/hitos/13c_m6_future_dates.md`): Marketing signed off the M5 batch
 * of {@link UNSIGNED_COPY_KEYS} in `docs/hitos/13b_copy_signoff.md` (8 of the original 9
 * keep their exact M5 text; `ticket.time.value` keeps its "hoy" text and gains the
 * signed `ticket.time.value.futureDate` variant for a day that is not today) — they are
 * REMOVED from {@link UNSIGNED_COPY_KEYS} below. `step1.subtitle` and `step2.h2` change
 * to the "(con selector)" variants `10b` section 4 already specified for when a date
 * picker exists (verbatim / a mechanical "drop 'de hoy'" of the already-signed text, per
 * `10b`'s own footnote). `step4.body` gains the `.futureDate` variant `10b` names
 * explicitly ("sustituir 'hoy' por 'el {{weekday}} {{day}} de {{month}}' ... en
 * step4.body"). The remaining M6 additions (the day-selector empty-state titles, the
 * receipt/day-label "future" variants, and the H5 timezone note) are Developers'
 * working text, newly marked SIN FIRMA in {@link UNSIGNED_COPY_KEYS} — including two
 * KEYS THAT ALREADY EXISTED (`step1.closedNow.closed.body` / `.pastLast.body`): their M5
 * text told the customer to "vuelve a intentarlo mañana/otro día", which stopped being
 * accurate once a day selector exists (the customer does not need to come back later —
 * they can pick another day right now), so M6 corrects the wording and re-flags it.
 */
export const PORTAL_COPY = {
  // ---- page / header (10b: Pagina / metadatos, Cabecera persistente)
  "meta.title": "Reserva en {{tenantName}}",
  "header.trustLine": "Sin registro. Sin contraseña. Solo tu nombre y tu teléfono.",
  "header.progressLabel": "Paso {{n}} de 3",

  // ---- step 1 - service
  "step1.h1": "Reserva en {{tenantName}} con solo 2 datos: tu nombre y tu teléfono",
  // Hito 13 M6: "(con selector)" variant of `10b` section 4 — drops "de hoy" now that the
  // portal offers a day picker (verbatim instruction: "volver al texto de 08c sin 'de hoy'").
  "step1.subtitle": "Elige tu servicio y tu horario. Te confirmamos en cuanto lo revisemos.",
  "step1.listLabel": "¿Qué quieres reservar?",
  "step1.payNote": "Se paga en el negocio, no aquí.",
  // `service.meta` of 10b ("{{durationMin}} min · {{price}} €") split in two because the
  // row lays duration and price out separately; same words, no new copy.
  "service.durationMin": "{{durationMin}} min",
  "service.price": "{{price}} €",
  "step1.emptyCatalog.title": "{{tenantName}} todavía no tiene servicios disponibles para reservar online.",
  "step1.emptyCatalog.body": "Vuelve a intentarlo más tarde.",
  "step1.loadError.title": "No hemos podido cargar los servicios de {{tenantName}}.",
  "step1.loadError.body": "Comprueba tu conexión e inténtalo de nuevo.",
  "step1.loadError.action": "Reintentar",
  // `step1.closedNow` of 10b has two variants (title / body split at the sentence break).
  "step1.closedNow.pastLast.title": "Ya no quedan horarios para hoy.",
  // Hito 13 M6 correction (SIN FIRMA, ver UNSIGNED_COPY_KEYS): la versión de M5 decía "Vuelve a
  // intentarlo mañana.", una instrucción que dejó de ser exacta en cuanto existe selector de día
  // (el cliente no tiene que "volver" - puede elegir otro día ahora mismo, y no tiene por qué ser mañana).
  "step1.closedNow.pastLast.body": "Elige un servicio y después otro día.",
  "step1.closedNow.closed.title": "{{tenantName}} hoy está cerrado.",
  // Misma corrección de M6 que la línea de arriba.
  "step1.closedNow.closed.body": "Elige un servicio y después otro día.",

  // ---- step 2 - schedule
  // Hito 13 M6: "(con selector)" variant of `10b` section 4, verbatim.
  "step2.h2": "Elige el día y el horario",
  "step2.subtitle": "Comprobaremos que siga libre en el momento de enviar tu solicitud.",
  "step2.dayLabel": "Hoy, {{weekday}} {{day}} de {{month}}",
  // Hito 13 M6 (SIN FIRMA): misma composición "{{weekday}} {{day}} de {{month}}" ya firmada, sin el
  // prefijo "Hoy," - usada cuando el día elegido en el selector no es hoy.
  "step2.dayLabel.future": "{{weekday}} {{day}} de {{month}}",
  "step2.resourceLabel": "¿Con quién o dónde?",
  "step2.honestyNote":
    "Estos horarios son los del horario del negocio. Al enviar tu solicitud comprobamos que siga libre; si alguien se adelanta, podrás elegir otro al momento.",
  "step2.back": "Cambiar servicio",
  "step2.empty.noFit.title": "No hay horarios suficientes para este servicio hoy.",
  // Hito 13 M6 (SIN FIRMA): variante para un día futuro elegido en el selector que no cabe (misma
  // causa que la de hoy - el servicio no cabe en la ventana - pero "hoy" sería inexacto).
  "step2.empty.noFit.future.title": "No hay horarios suficientes para este servicio el {{weekday}} {{day}} de {{month}}.",
  "step2.empty.noFit.body": "Prueba con un servicio más corto, o vuelve a intentarlo otro día.",
  "step2.empty.pastLast.title": "Ya no quedan horarios para hoy.",
  "step2.empty.pastLast.body": "Vuelve a intentarlo mañana.",
  "step2.empty.closed.title": "{{tenantName}} hoy está cerrado.",
  // Hito 13 M6 (SIN FIRMA): variante para un día futuro cerrado (p.ej. domingo). Reutiliza el mismo
  // `step2.empty.closed.body` ("Vuelve a intentarlo otro día.") - sigue siendo la instrucción correcta.
  "step2.empty.closed.future.title": "{{tenantName}} no abre el {{weekday}} {{day}} de {{month}}.",
  "step2.empty.closed.body": "Vuelve a intentarlo otro día.",
  "step2.noResources": "{{tenantName}} no tiene opciones disponibles para reservar por ahora.",
  // Hito 13 M6, hallazgo H5 (`09h` §6 / `docs/hitos/13c_m6_future_dates.md`): se muestra SOLO cuando el
  // día elegido (calendario del tenant) no coincide con "hoy" en el calendario del propio dispositivo del
  // cliente (puede pasar cerca de medianoche con dispositivo en otra zona) - para que nunca crea que
  // reserva un día distinto al que ve escrito. SIN FIRMA DE MARKETING (texto nuevo, no cubierto por 10b/13b).
  "step2.timezoneNote": "Estas horas son las del horario de {{tenantName}} (zona horaria: {{timezone}}).",

  // ---- step 3 - contact
  "step3.h2": "Casi listo — solo dos datos",
  "step3.change": "Cambiar",
  "step3.name.label": "Tu nombre",
  "step3.name.error": "Escribe tu nombre para continuar.", // existing string, unchanged
  "step3.phone.label": "Tu teléfono",
  "step3.phone.hint": "Te contactaremos a este número si el negocio necesita confirmar algo contigo.",
  "step3.phone.error": "Escribe tu teléfono para continuar.", // existing string, unchanged
  "step3.email.label": "Tu email (opcional)", // exact copy of 09b section 0.2
  "step3.email.hint": "Te avisamos por aquí en cuanto {{tenantName}} confirme o no pueda con tu horario.", // 09b section 0.2
  "step3.email.error": "Revisa tu email (por ejemplo, nombre@correo.com) o déjalo en blanco.",
  "step3.noAccount": "No necesitas crear ninguna cuenta. Tu teléfono es cómo {{tenantName}} te identifica.",
  // 10b proposes widening to "Tus datos" but that is pending Legal: keep the current text.
  "step3.privacy": "Tu número solo lo verá {{tenantName}} para gestionar tu reserva.",
  "step3.expectation": "Al enviarla, tu horario queda solicitado. {{tenantName}} la confirmará después de revisarla.",
  "step3.cta": "Enviar solicitud de reserva",
  "step3.cta.loading": "Enviando…",

  // ---- step 4 - submitted
  "step4.h2": "¡Solicitud enviada!",
  "step4.badge": "Pendiente de confirmación",
  "step4.body": "{{tenantName}} ha recibido tu solicitud para {{serviceName}} hoy a las {{time}}.",
  // Hito 13 M6: sustitución EXACTA que `10b` sección 4 especifica ("sustituir 'hoy' por 'el {{weekday}}
  // {{day}} de {{month}}' ... en step4.body") aplicada mecánicamente al texto ya firmado de arriba - firmada.
  "step4.body.futureDate": "{{tenantName}} ha recibido tu solicitud para {{serviceName}} el {{weekday}} {{day}} de {{month}} a las {{time}}.",
  "step4.contact": "Un responsable del negocio la revisará y se pondrá en contacto contigo al {{phoneNumber}} en cuanto quede confirmada.",
  "step4.emailLine": "También te avisaremos por email a {{email}}.",
  "step4.noAction": "No hace falta que hagas nada más por ahora.",

  // ---- unknown tenant page (existing strings, unchanged)
  "notFound.title": "No encontramos esta página de reservas.",
  "notFound.body": "Comprueba el enlace que te compartieron, o vuelve a intentarlo más tarde.",

  // Receipt ("Tu solicitud"), written by Design (10a 3.4, conflict K6) - SIGNED, `13b_copy_signoff.md` section 1.
  "ticket.title": "Tu solicitud",
  "ticket.service": "Servicio",
  "ticket.time": "Horario",
  "ticket.contact": "Contacto",
  // Composed by Developers from the signed fragment "hoy a las {{hora}}" of `step3.summary`/`step4.body` - SIGNED.
  "ticket.time.value": "hoy a las {{time}}",
  // Hito 13 M6: variante para un día futuro, texto EXACTO de `13b_copy_signoff.md` sección 1.1 ("Otro día
  // (nuevo, firmado)") - SIGNED, no compuesta por Developers.
  "ticket.time.value.futureDate": "el {{weekday}} {{day}} de {{month}} a las {{time}}",
  // aria-label of the receipt's "Cambiar" on the time line (the service one reuses the signed `step2.back`) - SIGNED.
  "ticket.change.time.aria": "Cambiar horario",
  // Morning/afternoon slot grouping, written by Design (10a 5.4, conflict K6) - SIGNED.
  "step2.group.morning": "Mañana",
  "step2.group.afternoon": "Tarde",
  // Load failure of the `Resource` list (10b only covers the services list). Body/action reuse `step1.loadError.*` - SIGNED.
  "step2.loadError.title": "No hemos podido cargar las opciones de {{tenantName}}.",

  // ======== SIN FIRMA DE MARKETING (see UNSIGNED_COPY_KEYS) — Hito 13 M6 ========
  // The pending-lines above are all signed (13b). Everything below is new M6 working text.
} as const;

export type PortalCopyKey = keyof typeof PORTAL_COPY;

/**
 * Keys with NO Marketing sign-off (`SIN FIRMA DE MARKETING`). Kept as data so the
 * list in the milestone report and this file cannot drift (a test checks every
 * entry exists).
 *
 * Hito 13 M5's original 9 (`ticket.*`, `step2.group.*`, `step2.loadError.title`) were
 * signed off by `docs/hitos/13b_copy_signoff.md` and REMOVED from this list in Hito 13
 * M6 (`docs/hitos/13c_m6_future_dates.md`). `ticket.time.value.futureDate` and
 * `step4.body.futureDate` are ALSO signed (13b verbatim / a `10b`-authorized mechanical
 * substitution respectively) and are therefore likewise NOT in this list. What remains
 * below is Developers' M6 working text pending Marketing review: two day-selector empty
 * -state titles, the receipt/day-label "day is not today" label, and the H5 timezone
 * note; plus two EXISTING keys whose text M6 had to correct for accuracy (see the
 * `step1.closedNow.*.body` comments above).
 *
 * Not built, therefore not in the dictionary: "Atras" and "hasta HH:mm" (Design's
 * Direction 3 strings; Direction 1 has no such element).
 */
export const UNSIGNED_COPY_KEYS = [
  "step1.closedNow.pastLast.body",
  "step1.closedNow.closed.body",
  "step2.dayLabel.future",
  "step2.empty.noFit.future.title",
  "step2.empty.closed.future.title",
  "step2.timezoneNote",
] as const satisfies readonly PortalCopyKey[];

export type CopyVars = Readonly<Record<string, string | number>>;

/**
 * Returns the dictionary text for `key`, replacing every `{{name}}` with `vars[name]`.
 * A placeholder with no matching variable is replaced by an empty string (a copy bug
 * must never crash the funnel; `lib/public-copy.test.ts` checks the variables of every key).
 */
export function copy(key: PortalCopyKey, vars: CopyVars = {}): string {
  return PORTAL_COPY[key].replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(vars[name] ?? ""));
}
