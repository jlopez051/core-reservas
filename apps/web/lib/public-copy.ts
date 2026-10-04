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
 * receipt/day-label "future" variant, and the H5 timezone note) shipped as Developers'
 * working text, marked SIN FIRMA.
 *
 * Hito 14 (`docs/hitos/14d_copy_signoff_followup.md`): Marketing signed off that M6
 * remainder. `step2.dayLabel.future`, `step2.empty.noFit.future.title` and
 * `step2.empty.closed.future.title` are approved VERBATIM (each is the correct mechanical
 * substitution of an already-signed pattern — "hoy" replaced by the explicit date, nothing
 * added or removed). `step2.timezoneNote` is REWRITTEN (see its inline comment) to name the
 * device/business contrast explicitly. All four are REMOVED from {@link UNSIGNED_COPY_KEYS}.
 * Two keys remain SIN FIRMA, out of this round's scope: `step1.closedNow.closed.body` /
 * `.pastLast.body` (the M6 correction of the M5 "vuelve a intentarlo mañana/otro día" text,
 * still pending Marketing review).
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
  // Hito 14 (SIGNED, docs/hitos/14d_copy_signoff_followup.md): misma composición "{{weekday}} {{day}}
  // de {{month}}" ya firmada, sin el prefijo "Hoy," - usada cuando el día elegido en el selector no es
  // hoy. Aprobada verbatim: es la aplicación mecánica correcta del patrón ya firmado, sin inventar texto.
  "step2.dayLabel.future": "{{weekday}} {{day}} de {{month}}",
  "step2.resourceLabel": "¿Con quién o dónde?",
  // Hito 21c: "del horario del negocio" dejó de ser exacto (cada opción puede tener su horario). SIN FIRMA DE
  // MARKETING este cambio de la primera frase; la segunda sigue igual.
  "step2.honestyNote":
    "Estos horarios son los del horario de atención. Al enviar tu solicitud comprobamos que siga libre; si alguien se adelanta, podrás elegir otro al momento.",
  "step2.back": "Cambiar servicio",
  "step2.empty.noFit.title": "No hay horarios suficientes para este servicio hoy.",
  // Hito 14 (SIGNED): variante para un día futuro elegido en el selector que no cabe (misma causa que
  // la de hoy - el servicio no cabe en la ventana - pero "hoy" sería inexacto). Aprobada verbatim: misma
  // frase ya firmada con "hoy" sustituido por la fecha explícita, sin añadir ni quitar significado.
  "step2.empty.noFit.future.title": "No hay horarios suficientes para este servicio el {{weekday}} {{day}} de {{month}}.",
  "step2.empty.noFit.body": "Prueba con un servicio más corto, o vuelve a intentarlo otro día.",
  "step2.empty.pastLast.title": "Ya no quedan horarios para hoy.",
  "step2.empty.pastLast.body": "Vuelve a intentarlo mañana.",
  "step2.empty.closed.title": "{{tenantName}} hoy está cerrado.",
  // Hito 14 (SIGNED): variante para un día futuro cerrado (p.ej. domingo). Reutiliza el mismo
  // `step2.empty.closed.body` ("Vuelve a intentarlo otro día.") - sigue siendo la instrucción correcta.
  // Aprobada verbatim: mismo patrón "{{tenantName}} + estado del día" que el resto de esta familia,
  // sin terminología de nicho ni promesa de disponibilidad.
  "step2.empty.closed.future.title": "{{tenantName}} no abre el {{weekday}} {{day}} de {{month}}.",
  "step2.empty.closed.body": "Vuelve a intentarlo otro día.",
  "step2.noResources": "{{tenantName}} no tiene opciones disponibles para reservar por ahora.",
  // Hito 13 M6, hallazgo H5 (`09h` §6 / `docs/hitos/13c_m6_future_dates.md`): se muestra SOLO cuando el
  // día elegido (calendario del tenant) no coincide con "hoy" en el calendario del propio dispositivo del
  // cliente (puede pasar cerca de medianoche con dispositivo en otra zona) - para que nunca crea que
  // reserva un día distinto al que ve escrito. Hito 14 (SIGNED, docs/hitos/14d_copy_signoff_followup.md):
  // reescrita para nombrar explícitamente el contraste que motiva el aviso (horas DEL NEGOCIO, no las de
  // "tu dispositivo") en vez de solo citar la zona horaria IANA sin contexto - el texto anterior daba el
  // dato correcto pero no decía contra qué se compara, que es justamente lo que el cliente necesita
  // entender cerca de medianoche.
  "step2.timezoneNote": "Estas horas son las de {{tenantName}} (zona horaria: {{timezone}}), no las de tu dispositivo.",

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
  // Hito 20f (A3): text approved by Juan as a DRAFT on 2026-10-02, to be reviewed with the legal texts (19e).
  "step3.marketingConsent":
    "Quiero recibir novedades y ofertas de {{tenantName}} por email. Puedes darte de baja cuando quieras.",
  // WhatsApp fase 1: text proposed in the plan (founder's choice pending), to be reviewed with the legal texts.
  "step3.whatsappConsent": "Quiero recibir avisos de esta reserva por WhatsApp.",
  "step3.noAccount": "No necesitas crear ninguna cuenta. Tu teléfono es cómo {{tenantName}} te identifica.",
  // 10b proposes widening to "Tus datos" but that is pending Legal: keep the current text.
  "step3.privacy": "Tu número solo lo verá {{tenantName}} para gestionar tu reserva.",
  // Hito 22a (SIN FIRMA): first layer of the data-protection notice (RGPD art. 13) + link to the full page.
  // `{{controller}}` goes mid-sentence: a registered name often ends in "S.L." and would double the full stop.
  "step3.privacy.basic":
    "{{controller}} es responsable de tus datos y los usa para gestionar tu reserva. Puedes pedir verlos, corregirlos o borrarlos.",
  "privacy.link": "Información sobre privacidad",
  "privacy.title": "Privacidad",
  "privacy.intro": "Cómo trata {{tenantName}} los datos que das al solicitar una reserva.",
  "privacy.back": "Volver",
  "landing.footer.privacy": "Privacidad",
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
  // Hito 22a (SIN FIRMA): every slot of the day is taken (real availability, B6).
  "step2.empty.full.title": "Ya no quedan horas libres este día.",
  "step2.empty.full.body": "Prueba con otro día.",
  // Hito 22a (SIN FIRMA): the customer's booking link. Without an email it is the only way back to the booking.
  "step4.manage.hint": "Guarda este enlace por si necesitas consultar o cancelar tu solicitud.",
  "step4.manage.link": "Ver o cancelar tu solicitud",
  "manage.title": "Tu reserva en {{tenantName}}",
  "manage.when": "{{weekday}} {{day}} de {{month}} a las {{time}}",
  "manage.service": "Servicio",
  "manage.resource": "Con",
  "manage.date": "Fecha",
  "manage.status.PENDING": "Pendiente de confirmación",
  "manage.status.CONFIRMED": "Confirmada",
  "manage.status.CANCELLED": "Cancelada",
  "manage.status.COMPLETED": "Finalizada",
  "manage.status.NO_SHOW": "Finalizada",
  "manage.cancel.deadline": "Puedes cambiarla o cancelarla desde aquí hasta el {{weekday}} {{day}} de {{month}} a las {{time}}.",
  "manage.cancel.cta": "Cancelar reserva",
  "manage.cancel.confirm": "¿Seguro que quieres cancelarla? No se puede deshacer.",
  "manage.cancel.confirmCta": "Sí, cancelar",
  "manage.cancel.keep": "No, mantenerla",
  "manage.cancel.loading": "Cancelando…",
  "manage.cancel.done": "Has cancelado tu reserva. {{tenantName}} ya está avisado.",
  "manage.cancel.tooLate": "Ya no se puede cancelar desde aquí. Si no puedes venir, avisa a {{tenantName}}.",
  "manage.cancel.callUs": "Llamar al {{phone}}",
  "manage.cancel.error": "No hemos podido cancelar la reserva. Inténtalo de nuevo en unos minutos.",
  "manage.bookAgain": "Hacer otra reserva",
  "manage.reschedule.cta": "Cambiar la hora",
  "manage.reschedule.note": "Al cambiar la hora, la reserva vuelve a quedar pendiente hasta que {{tenantName}} la confirme.",
  "manage.reschedule.submit": "Solicitar esta hora",
  "manage.reschedule.loading": "Enviando…",
  "manage.reschedule.back": "No cambiar",
  "manage.reschedule.done": "Has solicitado la nueva hora. {{tenantName}} te la confirmará.",
  "manage.whatsapp.status": "Recibes los avisos de tus reservas también por WhatsApp.",
  "manage.whatsapp.optOut": "Dejar de recibir avisos por WhatsApp",
  "manage.whatsapp.loading": "Guardando…",
  "manage.whatsapp.done": "Listo: ya no te enviaremos avisos por WhatsApp.",
  "manage.whatsapp.error": "No hemos podido guardar el cambio. Inténtalo de nuevo en unos minutos.",
  "manage.notFound.title": "Este enlace no funciona",
  "manage.notFound.body": "Puede que haya caducado o que esté incompleto. Si necesitas cambiar tu reserva, contacta con {{tenantName}}.",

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

  // ---- Hito 20a: per-Mood composition pieces (SIN FIRMA, see UNSIGNED_COPY_KEYS)
  // Day picker (replaces the native date input): short labels, the full date stays in the signed `step2.dayLabel*`.
  "day.today": "Hoy",
  "day.prev": "Día anterior",
  "day.next": "Día siguiente",
  "day.closed": "Cerrado",
  // Editorial summary: the receipt as one sentence. `{{when}}` is always the signed `ticket.time.value*` text.
  "summary.choose": "Has elegido {{serviceName}}. Ahora elige el día y la hora.",
  "summary.request": "Vas a solicitar {{serviceName}}, {{when}}.",
  "summary.request.resource": "Vas a solicitar {{serviceName}} con {{resourceName}}, {{when}}.",
  "summary.meta": "Son {{durationMin}} minutos.",
  "summary.meta.price": "Son {{durationMin}} minutos y {{price}} €, que pagas en el negocio.",

  // ---- Hito 21e: Contemporáneo funnel (SIN FIRMA, see UNSIGNED_COPY_KEYS)
  // Short step-1 headline approved by Juan (2026-10-02, option A); the "2 datos" sentence moves to the subtitle.
  "step1.h1.short": "Reserva en {{tenantName}}",
  "step1.twoData": "Con solo 2 datos: tu nombre y tu teléfono.",
  // Named steps of the step indicator; the list itself is labelled with the signed `header.progressLabel`.
  "steps.service": "Servicio",
  "steps.schedule": "Horario",
  "steps.contact": "Tus datos",
  "steps.service.hint": "Elige uno de la lista",
  "steps.schedule.hint": "Día, hora y con quién",
  "steps.contact.hint": "Nombre y teléfono",
  "steps.done": "hecho",
  "day.prevWeek": "Días anteriores",
  "day.nextWeek": "Días siguientes",
  "summary.total": "En el negocio",

  // ======== SIN FIRMA DE MARKETING (see UNSIGNED_COPY_KEYS) ========
  // The pending-lines above are all signed (13b for the M5 batch; Hito 14 for the M6
  // remainder — see the class-level doc comment). Only `step1.closedNow.*.body` remain
  // unsigned; every other key in this dictionary is Marketing-approved.

  // ---- Hito 20d - landing page (`docs/hitos/20d_landing_negocio_spec.md`). Developers' working text,
  // SIN FIRMA DE MARKETING: every key below is in UNSIGNED_COPY_KEYS.
  "landing.cta.book": "Reservar",
  "landing.cta.bookService.aria": "Reservar {{serviceName}}",
  "landing.services.title": "Servicios",
  "landing.services.loadError": "No hemos podido cargar los servicios aquí. Puedes verlos todos al reservar.",
  "landing.about.title": "Sobre nosotros",
  "landing.team.title": "Equipo",
  "landing.gallery.title": "Galería",
  "landing.hours.title": "Horario",
  "landing.hours.closed": "Cerrado",
  "landing.hours.today": "Hoy",
  "landing.contact.title": "Ubicación y contacto",
  "landing.contact.directions": "Cómo llegar",
  "landing.contact.phone": "Teléfono",
  "landing.contact.email": "Email",
  "landing.faq.title": "Preguntas frecuentes",
  "landing.footer.copyright": "© {{tenantName}}",
  "landing.weekday.mon": "Lunes",
  "landing.weekday.tue": "Martes",
  "landing.weekday.wed": "Miércoles",
  "landing.weekday.thu": "Jueves",
  "landing.weekday.fri": "Viernes",
  "landing.weekday.sat": "Sábado",
  "landing.weekday.sun": "Domingo",
  "landing.social.instagram": "Instagram",
  "landing.social.facebook": "Facebook",
  "landing.social.tiktok": "TikTok",
  "landing.social.web": "Web",
  "landing.cta.seeServices": "Ver servicios",
  "landing.nav.label": "Secciones de la página",
  "landing.nav.contact": "Contacto",
  "landing.status.open": "Abierto ahora · cierra a las {{time}}",
  "landing.status.opensToday": "Cerrado ahora · abre hoy a las {{time}}",
  "landing.status.opensTomorrow": "Cerrado ahora · abre mañana a las {{time}}",
  "landing.status.opensOn": "Cerrado ahora · abre el {{weekday}} a las {{time}}",
  "landing.status.closed": "Cerrado",
  "landing.facts.today": "Hoy",
  "landing.facts.closedToday": "Cerrado hoy",
  "landing.facts.address": "Dirección",
  "landing.highlights.title": "Por qué elegirnos",
  "landing.testimonials.title": "Lo que dicen nuestros clientes",
  "landing.final.title": "Reserva tu hora",
  "landing.final.text": "Eliges servicio, día y hora en un minuto, sin llamadas.",
  "landing.weekdayInline.mon": "lunes",
  "landing.weekdayInline.tue": "martes",
  "landing.weekdayInline.wed": "miércoles",
  "landing.weekdayInline.thu": "jueves",
  "landing.weekdayInline.fri": "viernes",
  "landing.weekdayInline.sat": "sábado",
  "landing.weekdayInline.sun": "domingo",
  "detail.back": "Volver a {{tenantName}}",
  "detail.meta.title": "{{pageName}} en {{tenantName}}",
  "detail.duration": "Duración",
  "detail.price": "Precio",
  "detail.service.book": "Reservar este servicio",
  "detail.service.providers": "Quién lo hace",
  "detail.service.others": "Otros servicios",
  "detail.team.services": "Servicios que hace",
  "detail.team.hours": "Horario",
  "detail.team.others": "Resto del equipo",
  "landing.products.title": "Productos",
  "landing.products.note": "Se compran en el negocio.",
  "detail.product.note": "Lo tienes a la venta en el negocio. Pregunta por él cuando vengas.",
  "detail.product.others": "Otros productos",
  // ---- Hito 24a (SIN FIRMA, see UNSIGNED_COPY_KEYS)
  "landing.contact.whatsapp": "WhatsApp",
  "landing.contact.whatsappAction": "Escribir por WhatsApp",
  "landing.cta.whatsapp": "WhatsApp",
  "landing.cta.whatsapp.aria": "Escribir a {{tenantName}} por WhatsApp",
  "landing.footer.legal": "Aviso legal",
  "landing.footer.contact": "Contacto",
  "landing.footer.follow": "Síguenos",
  "legal.title": "Aviso legal",
  "legal.intro": "Datos de quien es titular de esta web y condiciones para usarla.",
  // ---- Hito 24c (SIN FIRMA, see UNSIGNED_COPY_KEYS)
  "landing.cta.call": "Llamar",
  "landing.cta.call.aria": "Llamar a {{tenantName}}",
  "landing.announcement.label": "Aviso del negocio",
  // Hito 25a (F7): automatic notice of the business's closures (when no own notice is active).
  "closure.notice.ongoing": "Cerrado hasta el {{end}}.",
  "closure.notice.range": "Cerramos del {{start}} al {{end}}.",
  "closure.notice.day": "Cerramos el {{start}}.",
  "closure.notice.labelled": "{{label}}. {{notice}}",
  // Hito 25b (F6): first free slot under the hero buttons.
  "landing.nextSlot.today": "Próxima hora para reservar: hoy a las {{time}}",
  "landing.nextSlot.tomorrow": "Próxima hora para reservar: mañana a las {{time}}",
  "landing.nextSlot.on": "Próxima hora para reservar: el {{weekday}} {{day}} a las {{time}}",
  "landing.footer.pages": "Más información",
  "gallery.open": "Ampliar la foto {{index}} de {{total}}",
  "gallery.dialog": "Fotos de {{tenantName}}",
  "gallery.close": "Cerrar",
  "gallery.prev": "Foto anterior",
  "gallery.next": "Foto siguiente",
  "gallery.counter": "{{index}} de {{total}}",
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
 * substitution respectively) and are therefore likewise NOT in this list.
 *
 * Hito 14 (`docs/hitos/14d_copy_signoff_followup.md`) signs off M6's remaining batch:
 * `step2.dayLabel.future`, `step2.empty.noFit.future.title`, `step2.empty.closed.future.title`
 * (approved verbatim — each is a mechanical application of an already-signed pattern) and
 * `step2.timezoneNote` (rewritten to name the device/business contrast explicitly). All
 * four are REMOVED from this list. What remains below is `step1.closedNow.{pastLast,closed}.body`
 * — two EXISTING keys M6 had to correct for accuracy (see the comments above) that are
 * still pending Marketing review; they were not in this round's scope.
 *
 * Not built, therefore not in the dictionary: "Atras" and "hasta HH:mm" (Design's
 * Direction 3 strings; Direction 1 has no such element).
 */
export const UNSIGNED_COPY_KEYS = [
  // WhatsApp fase 1: Developers' working text, pending Marketing and legal review.
  "step3.whatsappConsent",
  // Hito 22a, data-protection notice: Developers' working text, pending Marketing AND legal review.
  "step3.privacy.basic",
  "privacy.link",
  "privacy.title",
  "privacy.intro",
  "privacy.back",
  "landing.footer.privacy",
  // Hito 22a, the customer's booking link and real availability: Developers' working text.
  "step2.empty.full.title",
  "step2.empty.full.body",
  "step4.manage.hint",
  "step4.manage.link",
  "manage.title",
  "manage.when",
  "manage.service",
  "manage.resource",
  "manage.date",
  "manage.status.PENDING",
  "manage.status.CONFIRMED",
  "manage.status.CANCELLED",
  "manage.status.COMPLETED",
  "manage.status.NO_SHOW",
  "manage.cancel.deadline",
  "manage.cancel.cta",
  "manage.cancel.confirm",
  "manage.cancel.confirmCta",
  "manage.cancel.keep",
  "manage.cancel.loading",
  "manage.cancel.done",
  "manage.cancel.tooLate",
  "manage.cancel.callUs",
  "manage.cancel.error",
  "manage.bookAgain",
  "manage.reschedule.cta",
  "manage.reschedule.note",
  "manage.reschedule.submit",
  "manage.reschedule.loading",
  "manage.reschedule.back",
  "manage.reschedule.done",
  "manage.whatsapp.status",
  "manage.whatsapp.optOut",
  "manage.whatsapp.loading",
  "manage.whatsapp.done",
  "manage.whatsapp.error",
  "manage.notFound.title",
  "manage.notFound.body",
  "step1.closedNow.pastLast.body",
  "step1.closedNow.closed.body",
  // Hito 20a (Moods de composición), written by Design for the new per-Mood pieces.
  "day.today",
  "day.prev",
  "day.next",
  "day.closed",
  "summary.choose",
  "summary.request",
  "summary.request.resource",
  "summary.meta",
  "summary.meta.price",
  "step1.h1.short",
  "step1.twoData",
  "steps.service",
  "steps.schedule",
  "steps.contact",
  "steps.service.hint",
  "steps.schedule.hint",
  "steps.contact.hint",
  "steps.done",
  "day.prevWeek",
  "day.nextWeek",
  "summary.total",
  "landing.cta.book",
  "landing.cta.bookService.aria",
  "landing.services.title",
  "landing.services.loadError",
  "landing.about.title",
  "landing.team.title",
  "landing.gallery.title",
  "landing.hours.title",
  "landing.hours.closed",
  "landing.hours.today",
  "landing.contact.title",
  "landing.contact.directions",
  "landing.contact.phone",
  "landing.contact.email",
  "landing.faq.title",
  "landing.footer.copyright",
  "landing.weekday.mon",
  "landing.weekday.tue",
  "landing.weekday.wed",
  "landing.weekday.thu",
  "landing.weekday.fri",
  "landing.weekday.sat",
  "landing.weekday.sun",
  "landing.social.instagram",
  "landing.social.facebook",
  "landing.social.tiktok",
  "landing.social.web",
  "landing.cta.seeServices",
  "landing.nav.label",
  "landing.nav.contact",
  "landing.status.open",
  "landing.status.opensToday",
  "landing.status.opensTomorrow",
  "landing.status.opensOn",
  "landing.status.closed",
  "landing.facts.today",
  "landing.facts.closedToday",
  "landing.facts.address",
  "landing.highlights.title",
  "landing.testimonials.title",
  "landing.final.title",
  "landing.final.text",
  "landing.weekdayInline.mon",
  "landing.weekdayInline.tue",
  "landing.weekdayInline.wed",
  "landing.weekdayInline.thu",
  "landing.weekdayInline.fri",
  "landing.weekdayInline.sat",
  "landing.weekdayInline.sun",
  "detail.back",
  "detail.meta.title",
  "detail.duration",
  "detail.price",
  "detail.service.book",
  "detail.service.providers",
  "detail.service.others",
  "detail.team.services",
  "detail.team.hours",
  "detail.team.others",
  "landing.products.title",
  "landing.products.note",
  "detail.product.note",
  "detail.product.others",
  "landing.contact.whatsapp",
  "landing.contact.whatsappAction",
  "landing.cta.whatsapp",
  "landing.cta.whatsapp.aria",
  "landing.footer.legal",
  "landing.footer.contact",
  "landing.footer.follow",
  "legal.title",
  "legal.intro",
  "landing.cta.call",
  "landing.cta.call.aria",
  "landing.announcement.label",
  "landing.footer.pages",
  "gallery.open",
  "gallery.dialog",
  "gallery.close",
  "gallery.prev",
  "gallery.next",
  "gallery.counter",
  "closure.notice.ongoing",
  "closure.notice.range",
  "closure.notice.day",
  "closure.notice.labelled",
  "landing.nextSlot.today",
  "landing.nextSlot.tomorrow",
  "landing.nextSlot.on",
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
