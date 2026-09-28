# Hito 14c — Revisión legal del aviso de privacidad (Paso 3, Portal Público)

**Fecha:** 2026-09-28
**Autor:** Legal (General Counsel, Claude Inc.) — revisión bajo petición del tracker `hito14-legal-privacy-review`.
**Alcance:** SOLO el texto de la clave `step3.privacy` de `apps/web/lib/public-copy.ts` y el estado de
cumplimiento de privacidad del Portal Público de Reservas. Documento de solo lectura — no se ha tocado
ningún archivo de código. La clave sigue, hoy, con su texto actual (`"Tu número solo lo verá {{tenantName}}
para gestionar tu reserva."`), marcada en `10b_portal_redesign_marketing.md` línea 233 como **pendiente de
revisión de Legal desde el Hito 8** y nunca resuelta hasta ahora.

---

## 1. Texto final propuesto para `step3.privacy`

**Reemplazo propuesto** (misma clave, mismo punto de inserción en el Paso 3, justo bajo los campos de
nombre/teléfono/email):

```
"step3.privacy": "Usamos tu nombre, teléfono y (si lo dejas) tu email solo para gestionar esta reserva con {{tenantName}}. No los compartimos con nadie más."
```

Justificación de cada decisión de redacción:

- **"Tus datos" en vez de "Tu número"**: la propuesta de `10b` (línea 233) de ampliar de "Tu número" a "Tus
  datos" estaba bien encaminada pero era demasiado vaga para servir de aviso — "tus datos" no dice cuáles.
  El texto propuesto los nombra (nombre, teléfono, email) sin volverse un muro de texto: sigue siendo una
  frase.
- **Coherente con "solo 2 datos"**: no contradice `header.trustLine` ("Sin registro. Sin contraseña. Solo tu
  nombre y tu teléfono.") ni `step1.h1` ("... con solo 2 datos ..."). El email opcional se menciona con
  "(si lo dejas)" en vez de listarlo como un tercer dato obligatorio, preservando la promesa de producto.
- **"No los compartimos con nadie más"**: literalmente cierto hoy — no hay terceros de analítica/rastreo
  (verificado en la sección 2) y el único destinatario externo es Resend, que actúa como **encargado del
  tratamiento** (envía el email que el propio negocio dispara), no como un tercero que recibe los datos para
  fines propios. Esta frase deja de ser cierta el día que se añada cualquier integración nueva que comparta
  datos con un tercero por cuenta propia (p. ej. publicidad, un CRM externo del negocio) — si eso ocurre, la
  frase debe revisarse ANTES de lanzar esa integración, no después.
- **Sin jerga legal**: nada de "responsable del tratamiento", "base legal", "interés legítimo" — esto vive en
  la política de privacidad completa (sección 2, hueco a cerrar), no en una microcopy de un paso de
  formulario.
- **Longitud**: una frase, coherente con el resto del diccionario `PORTAL_COPY` (ninguna entrada de Paso 3
  supera las dos frases cortas).

**Nota de proceso — a quién corresponde firmar este texto:** siguiendo la disciplina ya establecida en el
propio archivo (`UNSIGNED_COPY_KEYS`, comentario de cabecera: toda copy pasa por firma de Marketing antes de
entrar al diccionario como definitiva), este texto es una **propuesta de Legal**, no un texto ya firmado.
Marketing debe incorporarlo a su próxima ronda de firma de copy (el mismo mecanismo que usó para `13b`) y
Developers debe aplicarlo a `public-copy.ts` — ninguna de las dos cosas se ha hecho aquí, por diseño: esta
tarea es de solo lectura y, además, Marketing está editando ese mismo archivo en paralelo esta ronda.

---

## 2. Regímenes que probablemente aplican y huecos de cumplimiento

### Hechos verificados en el código (no asumidos)

- El Portal Público (`app/(public)/[slug]/`, Paso 3) pide **nombre y teléfono obligatorios, email opcional**
  (`apps/web/lib/public-copy.ts`, claves `step3.name.*`/`step3.phone.*`/`step3.email.*`).
- Esos datos crean un `User` (`prisma/schema.prisma`, modelo `User`: `id`, `tenantId`, `name`, `phoneNumber`,
  `email?`) y un `Booking`, en **una única base de datos PostgreSQL compartida entre todos los `Tenant`**,
  aislados lógicamente solo por `tenantId` (columna `tenantId` + índice, sin separación física de esquema ni
  base de datos por tenant).
- Las notificaciones salen vía **Resend** (`apps/api/src/infrastructure/email/resend-client.ts`), un
  proveedor externo de email transaccional; su infraestructura puede procesar datos fuera de la UE según su
  propia arquitectura (no verificable desde este repositorio — depende de la configuración de cuenta de
  Resend, fuera del alcance de esta revisión de código).
- **No hay cookies de analítica ni rastreo de terceros en el portal hoy.** Verificado: `public-api.ts` solo
  menciona "cookie" en un comentario que explica que el portal es anónimo por diseño y NO reenvía cookies de
  sesión; no hay scripts de `gtag`, Google Analytics, PostHog, Segment, Mixpanel, Hotjar, Meta Pixel ni
  similares en `app/(public)/`, `components/public/` ni el layout del portal. Confirma la expectativa del
  founder.

### Regímenes que probablemente aplican

- **RGPD (UE/EEE)**, si el negocio (`Tenant`) opera en la UE o si sus clientes finales (`User`) están en la
  UE — el modelo es agnóstico de país (`Tenant.timezone` sugiere multi-región, no hay campo de país en el
  esquema), así que la aplicabilidad depende de dónde operen los `Tenant` reales, no del código en sí.
- **Normativa española de protección de datos (LOPDGDD)** si algún `Tenant` u operación de la plataforma está
  radicada en España, complementaria al RGPD.
- Si en el futuro hay `Tenant`s o clientes fuera de la UE (p. ej. Latinoamérica), normativas locales
  equivalentes (LFPDPPP en México, LGPD en Brasil, etc.) — no evaluadas aquí por falta de esa información.
- **Nota:** esta lista es orientativa por diseño del producto (SaaS multi-inquilino, datos de contacto
  personal, proveedor de email transaccional), no una determinación jurisdiccional — eso depende de hechos
  de negocio que solo el founder puede aportar (sección 3).

### Huecos de cumplimiento detectados hoy

1. **No existe una política de privacidad completa y accesible en ningún lugar del sitio.** La única mención
   a privacidad en todo el portal es la microcopy de una línea de `step3.privacy` — no hay una página
   `/privacidad` ni enlace a una, ni en el portal público ni en el dashboard. Un aviso de una frase no
   sustituye una política de privacidad (identidad del responsable, finalidades, base legal, plazo de
   conservación, derechos del usuario, cómo ejercerlos) que casi cualquier régimen aplicable exige por
   separado.
2. **No hay una decisión formal sobre quién es el responsable del tratamiento.** Ver pregunta abierta en la
   sección 3 — sin esta decisión, ningún aviso de privacidad completo puede redactarse con precisión (el
   nombre del responsable es un campo obligatorio en prácticamente cualquier aviso RGPD-compatible).
3. **No hay un plazo de retención de datos definido en ningún sitio** (ni código, ni configuración, ni
   documentación de producto). `User`/`Booking` no tienen mecanismo de borrado, expiración ni anonimización
   visible en el esquema (`prisma/schema.prisma`) ni en los hitos revisados. Un régimen tipo RGPD exige que
   los datos no se conserven más de lo necesario para la finalidad — hoy no hay ninguna finalidad de
   retención declarada, lo que es en sí mismo el hueco.
4. **Resend como encargado del tratamiento sin evaluación documentada.** No se ha verificado en este
   repositorio si existe un Data Processing Agreement (DPA) firmado con Resend ni dónde procesa los datos su
   infraestructura — es una pregunta operativa/contractual, no de código, pero condiciona si "No los
   compartimos con nadie más" (texto propuesto en la sección 1) sigue siendo estrictamente exacto bajo un
   régimen que distingue "compartir con terceros" de "encargar el tratamiento a un proveedor".
5. **Aislamiento multi-inquilino es solo lógico (`tenantId`), no físico.** No es en sí mismo un
   incumplimiento, pero es un hecho relevante que cualquier análisis de responsable del tratamiento y de
   seguridad de datos (aplicable bajo RGPD art. 32) debe tener en cuenta explícitamente.

---

## 3. Preguntas que SOLO el founder puede responder

Estas preguntas no se han asumido ni decidido en este documento — bloquean cualquier política de privacidad
completa y, en el caso de la primera, también condicionan si el texto propuesto en la sección 1 es
jurídicamente preciso:

1. **¿Cuál es la jurisdicción principal del negocio?** (dónde está domiciliada la entidad que opera la
   plataforma SaaS, y en qué países operan los `Tenant`s objetivo). Determina qué régimen(es) aplican
   realmente, no solo cuáles "probablemente" aplican.
2. **¿Quién es el responsable del tratamiento de los datos de los `User` (clientes finales)?** ¿La
   plataforma (como responsable único, con cada `Tenant` como encargado o cliente), o cada `Tenant`
   individualmente (como responsable, con la plataforma actuando de encargado técnico)? El modelo
   multi-inquilino de marca blanca hace esta pregunta genuinamente abierta — ambas estructuras son comunes
   en SaaS de este tipo, y la respuesta cambia por completo quién firma el aviso de privacidad, quién
   responde a solicitudes de derechos de los usuarios, y qué cláusulas necesita el contrato entre la
   plataforma y cada `Tenant`.
3. **¿Cuál es el plazo de retención de los datos de los clientes finales** (`User`/`Booking`)? ¿Se borran
   tras un periodo de inactividad, se conservan indefinidamente mientras el `Tenant` esté activo, o depende
   de decisión del propio `Tenant`? Sin este dato no puede redactarse ni la política de privacidad completa
   ni implementarse ningún mecanismo técnico de borrado/expiración.

---

## 4. Trabajo NO realizado en este documento (alcance deliberadamente excluido)

- No se ha editado `apps/web/lib/public-copy.ts` ni ningún otro archivo de código — instrucción explícita de
  la tarea, por edición concurrente de Marketing sobre el mismo archivo esta ronda.
- No se ha escrito la política de privacidad completa — depende de las respuestas de la sección 3.
- No se ha evaluado el DPA de Resend ni su infraestructura real de procesamiento — fuera del alcance de una
  revisión de código.
- No se ha tocado `.claude/company/project.json` ni se ha ejecutado ningún comando `company project`, ni se
  ha hecho `git add`/`commit` — instrucción explícita de la tarea.

---

## Disclaimer

Este documento es apoyo para identificar cuestiones legales (*issue-spotting*) y no constituye asesoría
legal. Antes de publicar cualquier aviso de privacidad, política de privacidad completa, o de tomar
decisiones vinculantes sobre responsable del tratamiento, jurisdicción o plazos de retención, el founder debe
contar con la revisión de un profesional del derecho habilitado en la(s) jurisdicción(es) relevante(s).
