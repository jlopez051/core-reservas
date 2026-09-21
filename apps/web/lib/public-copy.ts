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
 * Marketing reviews them after M5.
 */
export const PORTAL_COPY = {
  // ---- page / header (10b: Pagina / metadatos, Cabecera persistente)
  "meta.title": "Reserva en {{tenantName}}",
  "header.trustLine": "Sin registro. Sin contraseña. Solo tu nombre y tu teléfono.",
  "header.progressLabel": "Paso {{n}} de 3",

  // ---- step 1 - service
  "step1.h1": "Reserva en {{tenantName}} con solo 2 datos: tu nombre y tu teléfono",
  "step1.subtitle": "Elige tu servicio y tu horario de hoy. Te confirmamos en cuanto lo revisemos.",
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
  "step1.closedNow.pastLast.body": "Vuelve a intentarlo mañana.",
  "step1.closedNow.closed.title": "{{tenantName}} hoy está cerrado.",
  "step1.closedNow.closed.body": "Vuelve a intentarlo otro día.",

  // ---- step 2 - schedule
  "step2.h2": "Elige tu horario de hoy",
  "step2.subtitle": "Comprobaremos que siga libre en el momento de enviar tu solicitud.",
  "step2.dayLabel": "Hoy, {{weekday}} {{day}} de {{month}}",
  "step2.resourceLabel": "¿Con quién o dónde?",
  "step2.honestyNote":
    "Estos horarios son los del horario del negocio. Al enviar tu solicitud comprobamos que siga libre; si alguien se adelanta, podrás elegir otro al momento.",
  "step2.back": "Cambiar servicio",
  "step2.empty.noFit.title": "No hay horarios suficientes para este servicio hoy.",
  "step2.empty.noFit.body": "Prueba con un servicio más corto, o vuelve a intentarlo otro día.",
  "step2.empty.pastLast.title": "Ya no quedan horarios para hoy.",
  "step2.empty.pastLast.body": "Vuelve a intentarlo mañana.",
  "step2.empty.closed.title": "{{tenantName}} hoy está cerrado.",
  "step2.empty.closed.body": "Vuelve a intentarlo otro día.",
  "step2.noResources": "{{tenantName}} no tiene opciones disponibles para reservar por ahora.",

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
  "step4.contact": "Un responsable del negocio la revisará y se pondrá en contacto contigo al {{phoneNumber}} en cuanto quede confirmada.",
  "step4.emailLine": "También te avisaremos por email a {{email}}.",
  "step4.noAction": "No hace falta que hagas nada más por ahora.",

  // ---- unknown tenant page (existing strings, unchanged)
  "notFound.title": "No encontramos esta página de reservas.",
  "notFound.body": "Comprueba el enlace que te compartieron, o vuelve a intentarlo más tarde.",

  // ======== SIN FIRMA DE MARKETING (see UNSIGNED_COPY_KEYS) ========
  // Receipt ("Tu solicitud"), written by Design (10a 3.4, conflict K6).
  "ticket.title": "Tu solicitud",
  "ticket.service": "Servicio",
  "ticket.time": "Horario",
  "ticket.contact": "Contacto",
  // Composed by Developers from the signed fragment "hoy a las {{hora}}" of `step3.summary`/`step4.body`.
  "ticket.time.value": "hoy a las {{time}}",
  // aria-label of the receipt's "Cambiar" on the time line (the service one reuses the signed `step2.back`).
  "ticket.change.time.aria": "Cambiar horario",
  // Morning/afternoon slot grouping, written by Design (10a 5.4, conflict K6).
  "step2.group.morning": "Mañana",
  "step2.group.afternoon": "Tarde",
  // Load failure of the `Resource` list (10b only covers the services list). Body/action reuse `step1.loadError.*`.
  "step2.loadError.title": "No hemos podido cargar las opciones de {{tenantName}}.",
} as const;

export type PortalCopyKey = keyof typeof PORTAL_COPY;

/**
 * Keys with NO Marketing sign-off (`SIN FIRMA DE MARKETING`). Kept as data so the
 * list in the milestone report and this file cannot drift (a test checks every
 * entry exists). Marketing reviews these after M5.
 *
 * Not built, therefore not in the dictionary: "Atras" and "hasta HH:mm" (Design's
 * Direction 3 strings; Direction 1 has no such element).
 */
export const UNSIGNED_COPY_KEYS = [
  "ticket.title",
  "ticket.service",
  "ticket.time",
  "ticket.contact",
  "ticket.time.value",
  "ticket.change.time.aria",
  "step2.group.morning",
  "step2.group.afternoon",
  "step2.loadError.title",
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
