# Hito 14d — Firma de copy pendiente (selector de fechas) + copy del email de no-show

Fecha 2026-09-28, HEAD `427e395` al empezar (sin `git add`/commit). Tarea del tracker:
`hito14-marketing-copy-followup`. Trabajo en paralelo con otros 4 agentes en el mismo directorio,
sin git worktrees; alcance cerrado a dos archivos, confirmado con `git status` antes y después de
editar: ningún otro archivo tocado por esta tarea, y `step3.privacy` (revisión de Legal en paralelo)
queda intacto.

## 1. Alcance

1. `apps/web/lib/public-copy.ts` — firmar las 4 claves de `UNSIGNED_COPY_KEYS` que quedaron sin
   firma tras el Hito 13 M6 (`docs/hitos/13c_m6_future_dates.md`): `step2.dayLabel.future`,
   `step2.empty.noFit.future.title`, `step2.empty.closed.future.title`, `step2.timezoneNote`.
2. `apps/api/src/infrastructure/email/templates/booking-cancelled-after-confirmed.template.ts` —
   firmar el copy del email de no-show (`docs/hitos/13d_noshow_notification.md`).

**Fuera de alcance, deliberadamente no tocado:** `step1.closedNow.pastLast.body` /
`step1.closedNow.closed.body` (las otras 2 claves que seguían en `UNSIGNED_COPY_KEYS`, no incluidas
en el encargo de esta ronda — siguen SIN FIRMA); `step3.privacy` (Legal la revisa en paralelo);
`apps/web/components/public/**` y cualquier otra clave de `public-copy.ts`/`booking-error-copy.ts`
ya firmada.

## 2. Texto por clave — antes / después

### 2.1 `apps/web/lib/public-copy.ts`

| Clave | Antes (SIN FIRMA) | Después (FIRMADO) | Veredicto |
|---|---|---|---|
| `step2.dayLabel.future` | `{{weekday}} {{day}} de {{month}}` | `{{weekday}} {{day}} de {{month}}` (sin cambios) | Aprobado verbatim |
| `step2.empty.noFit.future.title` | `No hay horarios suficientes para este servicio el {{weekday}} {{day}} de {{month}}.` | (sin cambios) | Aprobado verbatim |
| `step2.empty.closed.future.title` | `{{tenantName}} no abre el {{weekday}} {{day}} de {{month}}.` | (sin cambios) | Aprobado verbatim |
| `step2.timezoneNote` | `Estas horas son las del horario de {{tenantName}} (zona horaria: {{timezone}}).` | `Estas horas son las de {{tenantName}} (zona horaria: {{timezone}}), no las de tu dispositivo.` | **Reescrito** |

**Razonamiento (3 aprobadas verbatim):** las tres primeras son la sustitución mecánica correcta de
un patrón ya firmado por Marketing (`10b`/`13b`): la misma frase que ya decía "hoy" con "hoy"
sustituido por la fecha explícita del día elegido, sin añadir ni quitar significado. Verificado
contra el texto ya firmado hermano de cada una (`step2.dayLabel`, `step2.empty.noFit.title`,
`step2.empty.closed.title`) — coinciden estructuralmente palabra por palabra salvo el fragmento de
fecha. Sin lenguaje de disponibilidad prohibido ("libre"/"disponible ahora"/"quedan N"), sin
terminología de nicho, sin nombre de plataforma. No había nada que mejorar sin romper la
consistencia con el resto del diccionario — reescribir por reescribir habría sido ruido, no valor.

**Razonamiento (`step2.timezoneNote` reescrita):** el texto original daba el dato técnico correcto
(zona horaria IANA) pero no decía CONTRA QUÉ se compara. El propósito de esta clave (hallazgo H5,
`09h` §6 / `13c` §5) es evitar que un cliente cerca de medianoche, con el dispositivo en otra zona,
crea que reserva un día distinto al que ve escrito — es decir, el aviso existe específicamente para
señalar el contraste "hora del NEGOCIO" vs. "hora de TU dispositivo". El texto anterior nombraba
solo un lado de ese contraste; la reescritura lo nombra explícitamente ("no las de tu dispositivo"),
sirviendo mejor la única razón por la que esta clave existe. Se mantienen las mismas dos variables
(`tenantName`, `timezone`) — cero cambio de firma para los llamadores (`step2-schedule.tsx`,
`step4-confirmation.tsx`).

Métrica de éxito de este cambio: tasa de reservas con `startTime` fuera del día que el cliente
creía elegir (proxy: reclamaciones/soporte por "no era el día que pedí" cerca de medianoche) — sin
instrumentación dedicada hoy; queda como candidato de `12c`-style follow-up si el volumen del piloto
lo justifica.

`UNSIGNED_COPY_KEYS` pasa de 6 a 2 entradas: quedan solo `step1.closedNow.pastLast.body` y
`step1.closedNow.closed.body` (fuera de alcance de esta ronda, ver sección 1).

### 2.2 `apps/api/src/infrastructure/email/templates/booking-cancelled-after-confirmed.template.ts`

Único cambio de texto (el resto del email ya seguía correctamente los patrones aprobados — ver
sección 3):

| Elemento | Antes (SIN FIRMA) | Después (FIRMADO) |
|---|---|---|
| Párrafo de apertura | `Hola {{customerName}},<br /><br />Te avisamos de que tu cita en {{tenantName}}, que ya estaba confirmada, ha sido cancelada:` | `Hola {{customerName}},<br /><br />Tu cita en {{tenantName}} estaba confirmada, pero ha sido cancelada:` |

**Razonamiento:** esta frase es la más importante de todo el email — es la que tiene que evitar un
no-show, así que tiene que aterrizar de inmediato, sin fricción de lectura. La versión anterior
metía una cláusula relativa entre comas ("que ya estaba confirmada") en medio de la frase principal;
gramaticalmente correcta pero más lenta de procesar que el mensaje merece. La reescritura dice lo
mismo en dos cláusulas cortas y directas: "estaba confirmada" (hecho) + "pero ha sido cancelada"
(hecho), sin inventar un motivo (nunca dice por qué) y sin culpar al cliente en ningún momento (sujeto
siempre "tu cita"/el negocio, nunca "tú").

## 3. Resto del email — revisado y aprobado sin cambios

El resto de la plantilla ya seguía la disciplina léxica y visual aprobada, así que se firma tal cual:

- **H1** ("Tu cita en {{tenantName}} ha sido cancelada") y **asunto** (idéntico al H1) — directos, sin
  ambigüedad, coherentes con el patrón de `booking-confirmed`/`booking-cancelled` (asunto = H1).
- **"Ya no tienes que acudir a esta cita."** — la segunda frase más importante del email (instrucción
  de acción explícita); se mantiene en primera posición del párrafo de cierre, antes de ofrecer la
  recuperación.
- **"Si quieres, puedes elegir otro horario en {{tenantName}} ahora mismo: solo necesitas tu nombre y
  tu teléfono."** — coincide casi palabra por palabra con la frase ya firmada de
  `booking-cancelled.template.ts` (`13b`, "Puedes elegir otro horario en {{tenantName}} ahora mismo:
  solo necesitas tu nombre y tu teléfono."): usa "elegir", nunca "reservar"/"confirmar" como promesa,
  consistente con la disciplina léxica de `08c` §3.
- **CTA del botón** ("Buscar otro horario en {{tenantName}}") — texto idéntico al CTA ya firmado del
  email hermano. Botón neutro `#111827`, nunca rojo (confirmado por test: sin `#dc2626`/`#ef4444`/
  `#b91c1c`).
- **Pie** ("Este es un aviso automático de {{tenantName}}. No respondas a este email.") — idéntico a
  todos los demás templates de esta carpeta.
- Confirmado que el copy **nunca** usa la frase de rechazo de `PENDING` ("No hemos podido confirmar
  tu solicitud", "no tiene disponibilidad para ese horario", "Esto no significa que hayas hecho nada
  mal") — ese es un escenario distinto (solicitud nunca aceptada), cubierto por
  `booking-cancelled.template.ts`, sin tocar. Verificado por test dedicado (sección 4).
- Confirmado que **no culpa al cliente ni inventa un motivo** de la cancelación en ningún punto del
  texto (nunca dice por qué se canceló; nunca usa "tu error"/"cancelaste"/"culpa").

Se quita el comentario de cabecera "COPY SIN FIRMA DE MARKETING" y se sustituye por la nota de firma
(ver diff del archivo).

## 4. Verificación

### 4.1 Tests existentes (sin nuevos archivos de test; ampliados los dos ya mandados en el encargo)

```
TZ=UTC npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/public-copy.test.ts
ℹ tests 14
ℹ suites 0
ℹ pass 14
ℹ fail 0

TZ=UTC npx tsx --tsconfig apps/web/tsconfig.json --test apps/api/src/infrastructure/email/templates/email-templates.test.ts
ℹ tests 21
ℹ suites 6
ℹ pass 21
ℹ fail 0
```

`public-copy.test.ts` ganó 1 test nuevo (`docs/hitos/14d_copy_signoff_followup.md's 4 keys are
SIGNED...`, mismo patrón que el test de `13b` que ya existía para el lote anterior) y el test que
antes exigía las 6 claves en `UNSIGNED_COPY_KEYS` se actualizó para exigir solo las 2 que quedan
(`step1.closedNow.*.body`) — el resto de tests (léxico, "hoy"/"no hoy", variables permitidas, etc.)
pasan sin ningún ajuste porque el nuevo texto de `step2.timezoneNote` no introduce ninguna palabra
prohibida ni una variable nueva.

`email-templates.test.ts` no necesitó ningún cambio: el `describe("booking-cancelled-after-confirmed"
...)` ya cubría exactamente lo que este cambio debía seguir cumpliendo (nunca la frase de rechazo de
`PENDING`, botón nunca rojo, sin culpar/inventar motivo, escapado de HTML) y sigue en verde con el
párrafo de apertura reescrito.

### 4.2 `typecheck` (dentro del cerrojo `/tmp/alpha-web.lock`, liberado al terminar vía `trap`)

```
npm run typecheck --workspace=apps/web
  > next typegen && tsc --noEmit
  Generating route types...
  ✓ Types generated successfully
  exit 0

npx tsc --noEmit -p apps/api/tsconfig.json
  exit 0 (sin salida)
```

### 4.3 Alcance — confirmado con `git status --short`

```
 M apps/api/src/infrastructure/email/templates/booking-cancelled-after-confirmed.template.ts
 M apps/web/lib/public-copy.test.ts
 M apps/web/lib/public-copy.ts
```

Solo los 2 archivos del encargo + su archivo de test compañero (`public-copy.test.ts`; el template no
tiene test propio, comparte `email-templates.test.ts` con el resto de plantillas, ya actualizado sin
crear archivo nuevo). `step3.privacy` intacto (verificado con `git diff | grep`, sin coincidencias).
Los archivos `docs/hitos/14a_*`/`14b_*`/`14c_*`/`14e_*` sin seguimiento en el `git status` son de los
otros 4 agentes en paralelo, no de esta tarea.

## 5. Confirmación

Sin `git add`/commit. Sin escritura en `.claude/company/project.json` ni `company project ...`. Cero
dependencias, endpoints o migraciones. Cero archivos fuera del alcance cerrado del encargo (más el
test compañero, necesario para que la firma quede verificable en código, no solo en este documento).
