Documento de Cierre: Hito 9, Fase A — Blueprint de Diseño: Triaje rápido de reservas `PENDING`

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Fase: Hito 9, Fase A (Diseño) — **especificación, sin código de producción**
Estado: Propuesta de Diseño — pendiente de aprobación explícita del founder antes de que Developers
construya nada. Ningún `.tsx`/`.css` se entrega en este documento; los bloques de código son
nombres de variables, props y ASCII wireframes ilustrativos, igual que en `08d`.
Autor: VP de Diseño, Task Force Core Reservas
Fuentes de verdad leídas directamente (no parafraseadas de memoria, root `CLAUDE.md` sección 5):
- `apps/web/app/(dashboard)/page.tsx` — "centro de mando" actual (KPIs, toggle Agenda/Calendario, `DateNav`).
- `apps/web/app/(dashboard)/booking-agenda-view.tsx` — tarjetas por hora, botones de transición de estado ya existentes.
- `apps/web/app/(dashboard)/booking-calendar-view.tsx` — `react-big-calendar` restilizado, `HoverCard` de solo lectura.
- `apps/web/lib/booking-lookups.ts` — `getValidNextStatuses`, `computeDashboardKpis`, tokens de estado.
- `apps/web/components/dashboard/sidebar.tsx` — shell de navegación, sin datos de negocio hoy.
- `apps/web/app/globals.css` — los 4 colores de estado fijos (Hito 6).
- `apps/web/package.json` — dependencias instaladas (verificación de que no hace falta ninguna nueva).
- `docs/hitos/08d_fase3_design_spec.md` — formato y rigor de referencia para este documento.

---

## 0. Resumen ejecutivo y decisión

El founder pidió evaluar 2 opciones para que un `Operator` acepte/rechace una reserva `PENDING`
de forma rápida y fluida, y dar una recomendación final, no una lista neutra.

**Recomendación: Opción 2 — integración en la Agenda/Calendario ya existentes.** Se rechaza la
bandeja de entrada dedicada (Opción 1). La razón central no es de gusto sino de auditoría: al leer
el código real antes de proponer nada, se descubrió que **la Vista Agenda ya implementa el 80% del
flujo pedido** — cada `BookingCard` ya renderiza botones de transición de estado inline
(`Confirmar`/`Cancelar`) sin ningún modal, para cualquier reserva `PENDING`
(`booking-agenda-view.tsx` líneas 152-167). Construir una bandeja nueva duplicaría esa UI filtrada
por estado, obligaría al Operator a aprender y recordar revisar una pantalla más, y violaría la
regla de "cero UI muerta" que el propio departamento fijó en `08d` (sección 7.1). La brecha real
no es "falta un flujo de acción" — es que **(a)** la Vista Calendario, la alternativa que el propio
founder aprobó en Hito 7, no tiene ningún control de acción hoy (solo un `HoverCard` de solo
lectura), y **(b)** no existe ningún indicador de "pendientes" que sea visible sin estar ya en el
día correcto del calendario. Este documento cierra esas dos brechas exactas, más un refinamiento de
fricción en el flujo de rechazo que la Vista Agenda todavía no distingue de una cancelación
ordinaria.

Cero tokens de color nuevos. Cero dependencias npm nuevas (verificado contra
`apps/web/package.json` — sección 8.3). Cero endpoints nuevos — `GET /api/bookings?status=PENDING`
ya existe (`booking-lookups.ts`, comentario de cabecera: "only resourceId/userId/status").

---

## 1. Auditoría de lo que ya existe (para no reconstruir nada)

| Pieza | Estado real hoy | Fuente |
|---|---|---|
| Distinción visual `PENDING` | Ya existe — `--status-pending` (ámbar), fijo, no brandeable, ya usado en el badge de la tarjeta de Agenda y en el color del evento del Calendario | `globals.css`, `booking-lookups.ts#BOOKING_STATUS_BADGE_CLASSNAMES`/`BOOKING_STATUS_CSS_VARS` |
| Aceptar/rechazar en Agenda | Ya existe — botones inline por tarjeta, sin modal, llaman `PATCH /api/bookings/:id` | `booking-agenda-view.tsx` líneas 39-170 |
| Aceptar/rechazar en Calendario | **No existe** — el evento solo abre un `HoverCard` de solo lectura (nombre, servicio, recurso, hora, badge de estado). Ningún botón de acción, para ningún estado | `booking-calendar-view.tsx` líneas 200-221 |
| Confirmación adicional antes de rechazar | **No existe** — "Cancelar" es un único clic, mismo botón/etiqueta tanto para rechazar una `PENDING` como para cancelar una `CONFIRMED` ya aceptada | `booking-agenda-view.tsx` línea 28-33 (`STATUS_ACTION_LABELS`), sin distinción por estado de origen |
| Contador de pendientes | Existe uno, pero **acotado al día seleccionado** (`kpis.pendingConfirmationCount`, calculado solo sobre `bookingsForSelectedDate`) — una solicitud `PENDING` para dentro de 4 días no aparece en ningún sitio hasta que el Operator navega manualmente a ese día | `booking-lookups.ts#computeDashboardKpis`, `page.tsx` línea 167 |
| Indicador fijo en el layout (sidebar) | **No existe** — `DashboardSidebar` es hoy puramente presentacional (`tenantName`/`logoUrl` como únicas props), no recibe ni consulta datos de reservas | `components/dashboard/sidebar.tsx` |
| Feedback tras la acción | Parcial — el botón muestra `"…"` mientras la petición está en curso y el color/etiqueta del badge cambia al terminar, pero es una espera a la respuesta de red (no optimista), y no hay ninguna confirmación textual de cierre ("se rechazó", "se confirmó") | `booking-agenda-view.tsx#handleTransition` |
| Filtro por `status` en el backend | Ya existe — `GET /api/bookings?status=PENDING` es soportado hoy sin cambios | comentario de cabecera de `booking-lookups.ts` |

---

## 2. Las 2 opciones evaluadas

### Opción 1 — Bandeja de entrada dedicada

Una pantalla nueva (`/pending` o similar) que lista solo `Booking[status=PENDING]`, con acciones
una a una o en lote.

**A favor:** agrupa todas las solicitudes sin importar en qué día caiga la cita; es el patrón más
familiar de "bandeja de entrada" (email, soporte).

**En contra (por qué se descarta):**
1. Duplica una UI que ya existe — la tarjeta de reserva de la Vista Agenda ya tiene exactamente los
   botones que una bandeja necesitaría. Construir una segunda implementación de la misma tarjeta
   filtrada por estado es trabajo redundante y una superficie más que mantener sincronizada.
2. Fragmenta dónde mira el Operator: ahora tiene que recordar comprobar dos sitios (Agenda del día
   + Bandeja) en vez de uno. El propio founder pidió "rápido", y una pantalla nueva en la
   navegación es, por definición, un paso adicional de descubrimiento respecto a algo que ya está
   en su campo de visión por defecto.
3. Pierde contexto de calendario: aceptar una solicitud es una decisión que depende de qué más hay
   agendado ese recurso a esa hora. Una bandeja aislada de fecha/hora no muestra ese contexto sin
   abrir la reserva; la Agenda/Calendario ya lo muestran gratis, porque la tarjeta/evento vive junto
   a las demás reservas de ese recurso y esa franja.
4. Añade un ítem de navegación, un guard de rol, y un nuevo `useEffect` de carga — superficie de
   mantenimiento no trivial para resolver un problema que ya está resuelto al 80%.

### Opción 2 — Integración en Agenda/Calendario (recomendada)

Cierra únicamente las 2 brechas reales identificadas en la sección 1: acción dentro del
`HoverCard` del Calendario (hoy solo lectura), y un indicador fijo de pendientes fuera del rango de
fecha seleccionado (hoy no existe en ningún punto del layout).

**A favor:**
1. Cero pantalla nueva, cero ítem de navegación nuevo, cero guard de rol nuevo.
2. Reutiliza el patrón de botones inline que ya funciona y ya está probado en producción (Hito 7).
3. El contexto de calendario (qué más hay agendado) está siempre presente, porque la acción ocurre
   literalmente sobre la tarjeta/evento que ya vive ahí.
4. El color de estado `PENDING` ya es distintivo en ambas vistas — no hace falta inventar nada
   visual nuevo para "que se note".

**En contra (riesgo honesto, no oculto):** si el volumen de solicitudes `PENDING` crece y quedan
repartidas en muchos días distintos, un Operator tendría que navegar día a día para encontrarlas
todas — el punto débil real de esta opción frente a una bandeja. Este documento no ignora ese
riesgo: lo resuelve con la idea distintiva de la sección 4 (el badge accionable "ir a la más
antigua"), y lo deja documentado como criterio explícito de revisión futura en la sección 11.

### Tabla comparativa

| Criterio | Opción 1 (Bandeja) | Opción 2 (Integración) |
|---|---|---|
| Reutiliza UI ya construida | No — la duplica | Sí — extiende `BookingCard`/`HoverCard` existentes |
| Pantalla/nav item nuevo | Sí | No |
| Contexto de calendario visible al decidir | No, salvo que se abra la reserva | Sí, por construcción |
| Visibilidad cross-día sin navegar | Sí, nativamente | Requiere el badge de la sección 4 (se añade aquí) |
| Coste de mantenimiento | Alto (segunda superficie de la misma entidad) | Bajo (misma superficie, 2 huecos cerrados) |
| Alineado con "cero UI muerta" (`08d`, 7.1) | No | Sí |

**Decisión final: Opción 2.** Se construye sobre lo que ya existe; se añade únicamente lo que falta.

---

## 3. Fundamentos del sistema de diseño reutilizados (cero cambios)

| Token/patrón | Origen | Uso en este blueprint |
|---|---|---|
| `--status-pending` / `--status-pending-foreground` | `globals.css` (Hito 6, fijo, no brandeable) | Badge de tarjeta (ya existe), color de evento de calendario (ya existe), **nuevo:** badge numérico del sidebar (sección 5) |
| `--status-confirmed` / `--status-cancelled` | `globals.css` | Micro-confirmación inline tras aceptar/rechazar (sección 6) |
| `--destructive` | `globals.css` (baseline shadcn) | Botón "Rechazar" y su estado armado de confirmación (sección 4.2) — mismo token que ya usa el `Button variant="destructive"` de `booking-agenda-view.tsx` línea 158, cero cambio |
| `--ring` / `focus-visible:ring-2` | patrón ya usado en `sidebar.tsx`/`booking-*-view.tsx` | Foco de teclado en todos los controles nuevos |
| `HoverCard` (`components/ui/hover-card.tsx`) | Ya instalado, sobre `radix-ui` (paquete único ya en `package.json`, sin nueva dependencia) | Se extiende su contenido, no se reemplaza el componente |
| `Button` (`components/ui/button.tsx`), variantes `default`/`outline`/`destructive`/`ghost` | Ya existen | Todos los botones nuevos de este blueprint reutilizan variantes existentes, ninguna nueva |

No se propone ningún token de color nuevo — el ámbar de `PENDING` ya es la única señal visual que
esta feature necesita, y ya está desplegado en las dos vistas.

---

## 4. La idea distintiva: el badge accionable "ir a la más antigua"

El riesgo honesto de la Opción 2 (sección 2) es que una solicitud `PENDING` en un día que el
Operator no está mirando puede pasar desapercibida. La solución no es construir una bandeja — es
convertir el contador de pendientes en un **atajo de navegación**, no solo un número decorativo.

```
┌──────────────────────────────┐
│ [≡]                      [x] │  <- cabecera del sidebar
│                               │
│  •  Dashboard          ⓹     │  <- badge ámbar, 20×20px mín., solo si count > 0
│  •  Clientes                  │
│  •  Recursos                  │
│  •  Servicios                 │
│  •  Equipo                    │
│  •  Ajustes                   │
└──────────────────────────────┘
```

- **Fuente de datos:** `GET /api/bookings?status=PENDING` (ya soportado por el backend, sin cambio
  alguno) — el sidebar pasa de ser puramente presentacional a hacer un fetch ligero propio,
  independiente del `bookings` que carga `page.tsx`, ya que el sidebar vive en un layout que
  envuelve todas las pantallas del dashboard, no solo `/`.
- **Contenido del badge:** el conteo total de `PENDING` del tenant, **sin acotar por día** — a
  diferencia del KPI existente de `page.tsx` (ver corrección de nombre en sección 5.3).
- **Comportamiento al hacer clic:** no es solo un enlace a `/`. Con las reservas `PENDING` ya
  obtenidas para pintar el número, el sidebar ordena esa misma lista por `createdAt` ascendente (la
  solicitud que más tiempo lleva esperando respuesta, no la cita más próxima) y construye el enlace
  a `/` con esa reserva como objetivo. Al aterrizar en `/`, el Dashboard:
  1. Ajusta `selectedDate` a la fecha de `startTime` de esa reserva (para que aparezca en la Agenda
     sin que el Operator tenga que buscarla).
  2. Hace scroll hasta su tarjeta (`scrollIntoView({ block: "center" })`, instantáneo bajo
     `prefers-reduced-motion: reduce`, suave en caso contrario).
  3. Le aplica un realce estático (`ring: 2px var(--status-pending-foreground)`, sin animación de
     parpadeo) que permanece hasta que el Operator interactúa con la página (clic o scroll manual)
     — nunca un temporizador que lo retire solo, para no exigir que "lo vea a tiempo".
- **Regla de "cero UI muerta":** si `count === 0`, el badge no se renderiza en absoluto (ni un `0`,
  ni un círculo vacío) — mismo principio ya aplicado en `08d` sección 7.1.
- **Sidebar colapsado:** cuando `collapsed === true` (el sidebar ya soporta este estado,
  `sidebar.tsx` línea 92), las etiquetas de texto desaparecen pero los íconos permanecen — el badge
  se reposiciona como una insignia superpuesta en la esquina superior derecha del ítem
  "Dashboard" (`position: absolute`, mismo color/token), para que la señal de urgencia nunca
  dependa de que el sidebar esté expandido.
- **Accesibilidad del badge:** el número visible va acompañado de un `<span className="sr-only">`
  con la frase completa, ej. `"5 solicitudes pendientes de confirmación"` — un lector de pantalla
  nunca debe anunciar solo `"5"` sin contexto.

Esta es la pieza que resuelve el riesgo honesto de la sección 2 sin construir una segunda pantalla:
el contador ya no es solo informativo, es la puerta de entrada directa a la solicitud que más
tiempo lleva esperando.

---

## 5. Vista Agenda — refinamiento del flujo ya existente

### 5.1. Lo que se mantiene sin cambios

- La tarjeta completa, el badge de estado, el layout de `booking-agenda-view.tsx` (líneas 124-170)
  no cambian de forma. El botón "Confirmar" para una `PENDING` **no cambia** — sigue siendo 1 clic,
  sin fricción añadida, porque aceptar una solicitud es una acción de bajo riesgo (reversible con
  un segundo clic si hace falta, y no perjudica a un cliente que ya está esperando una respuesta
  positiva).

### 5.2. Lo que cambia — distinguir "rechazar una solicitud" de "cancelar una cita ya aceptada"

Hoy `STATUS_ACTION_LABELS.CANCELLED = "Cancelar"` se usa igual para ambos casos. Esto contradice el
propio criterio del founder: rechazar una `PENDING` afecta a un cliente real que todavía no ha
recibido ninguna respuesta, mientras que cancelar una `CONFIRMED` es una cita que ya se había
aceptado. Se propone diferenciar por el **estado de origen** de la transición, no por el estado
destino:

| Transición | Etiqueta del botón | Variante | Confirmación adicional |
|---|---|---|---|
| `PENDING → CONFIRMED` | "Confirmar" | `outline` (sin cambio) | No — bajo riesgo, reversible |
| `PENDING → CANCELLED` | **"Rechazar"** (nuevo, antes "Cancelar") | `destructive` (sin cambio) | **Sí — nueva, ver 5.3** |
| `CONFIRMED → CANCELLED` | "Cancelar" (sin cambio) | `destructive` (sin cambio) | No, fuera de alcance de este hito (ver sección 11) |
| `CONFIRMED → COMPLETED` | "Completar" (sin cambio) | `outline` (sin cambio) | No |

### 5.3. El paso de confirmación de "Rechazar" — inline, no modal

Un modal interrumpe el flujo que el founder pidió que fuera "fluido"; en su lugar, el mismo patrón
"armado" que ya usa el resto del sistema para decisiones destructivas de bajo-a-medio riesgo (2
clics en el mismo sitio, sin navegación):

```
Estado normal:
┌─────────────────────────────────────┐
│ [ Confirmar ]      [ Rechazar ]      │
└─────────────────────────────────────┘

Tras 1er clic en "Rechazar" (estado armado):
┌─────────────────────────────────────┐
│ ¿Rechazar esta solicitud?            │
│ [ Sí, rechazar ]   [ No, mantener ]  │
└─────────────────────────────────────┘

Tras 2º clic en "Sí, rechazar" — micro-confirmación inline (~1.5s):
┌─────────────────────────────────────┐
│ ✓ Solicitud rechazada                 │  <- --status-cancelled-foreground, 13px
└─────────────────────────────────────┘

Después de ese instante: la tarjeta ya no tiene fila de botones (CANCELLED
no tiene transiciones siguientes, getValidNextStatuses(CANCELLED) === []),
el badge de cabecera ya muestra "Cancelada" en el color fijo del sistema.
```

- **Auto-reversión del estado armado:** si el Operator no confirma en 5 segundos, la fila vuelve
  silenciosamente al estado normal ("Confirmar"/"Rechazar") — sin error, sin aviso, un simple
  temporizador de seguridad para que un estado a medio camino no quede pegado si el Operator se
  distrae. También revierte con `Escape` o si el foco sale de la tarjeta.
- **"Confirmar" nunca se oculta durante el estado armado de "Rechazar"** — el Operator puede
  arrepentirse de haber iniciado un rechazo y aceptar la solicitud directamente, sin tener que
  cancelar el armado primero. Espec: durante el estado armado, la fila muestra únicamente
  `["Sí, rechazar", "No, mantener"]`, y "No, mantener" es idéntico en efecto a dejar que expire el
  temporizador — ambos devuelven a la fila normal completa (`Confirmar`/`Rechazar`).

### 5.4. Feedback inmediato — optimista, con reversión honesta

Hoy `handleTransition` espera la respuesta de `PATCH /api/bookings/:id` antes de actualizar el
estado (`booking-agenda-view.tsx` líneas 108-122) — correcto pero no "fluido" bajo el criterio
explícito del founder. Se especifica una actualización **optimista**:

1. Al confirmar la acción (clic en "Confirmar", o 2º clic en "Sí, rechazar"), la tarjeta actualiza
   su badge/estado visual de inmediato, sin esperar la red.
2. Si `PATCH` responde con éxito, no pasa nada más — el estado optimista ya era el correcto.
3. Si `PATCH` falla (ej. `409` porque alguien más ya transicionó esa reserva entre medias — la
   misma condición de carrera que ya contempla el backend, `apps/api`'s `isValidStatusTransition`),
   la tarjeta **revierte** al estado anterior y muestra el mismo `role="alert"` de error en línea
   que ya existe hoy (`booking-agenda-view.tsx` línea 146-150), sin inventar un mecanismo de error
   nuevo — reutiliza `actionError`.

---

## 6. Vista Calendario — cierre de la brecha real

El `HoverCard` de `booking-calendar-view.tsx` (líneas 200-221) es hoy exclusivamente de lectura,
para cualquier estado. Se extiende **únicamente cuando `booking.status === "PENDING"`** — el resto
de estados (`CONFIRMED`/`CANCELLED`/`COMPLETED`) mantiene el `HoverCard` exactamente como está hoy,
sin botones, para no sobrecargar de controles reservas sobre las que ya no hay nada que decidir en
este flujo.

```
┌───────────────────────────────────┐
│ María Fernández Delgado    ● Pendiente │  <- header ya existente, sin cambio
│ Corte + baño + deslanado · 35,00 €     │  <- ya existente
│ Sala 2 (Recepción)                     │  <- ya existente
│ 11:00 – 12:00                          │  <- ya existente
│───────────────────────────────────────│  <- hairline nuevo, --border
│ [ Confirmar ]        [ Rechazar ]      │  <- NUEVO, solo si status === PENDING
└───────────────────────────────────────┘
```

- Mismos componentes, mismas etiquetas, mismo patrón armado de "Rechazar" que la sección 5.3 —
  ninguna divergencia de vocabulario entre las dos vistas.
- **Diferencia de comportamiento necesaria por ser `HoverCard` (se abre al pasar el ratón, se
  cierra al retirarlo):** tras una acción con éxito, el `HoverCard` se mantiene abierto de forma
  controlada (`open`/`onOpenChange` controlados en vez de solo `openDelay`/`closeDelay`) durante
  ~1.2s adicionales para mostrar la misma micro-confirmación inline de la sección 5.3, incluso si
  el Operator ya retiró el ratón — de lo contrario la confirmación desaparecería antes de poder
  leerse, porque el cierre por `mouseleave` competiría con el propio mensaje de cierre.
- El chip del evento en el grid actualiza su color de inmediato tras la acción (ya es una
  propiedad derivada de `booking.status` vía `eventPropGetter`, sin cambio de mecanismo — línea
  156-159 de `booking-calendar-view.tsx`), reforzando visualmente el resultado incluso después de
  que el `HoverCard` se cierre.
- Nota de contenido real: probado mentalmente contra el caso límite de la propia doc-comment del
  archivo — un evento de 15-30 min de alto muy reducido. El botón "Rechazar" NO vive dentro del
  chip del evento (eso ya rompería con `min-w-0`/`truncate`, ver comentario de la línea 169-177);
  vive exclusivamente dentro del `HoverCardContent`, que ya tiene ancho fijo (`w-72`,
  `hover-card.tsx` línea 45) independiente del tamaño del evento que lo dispara.

---

## 7. Corrección de nomenclatura del KPI existente (sin cambio de comportamiento del cálculo)

Con el badge global de la sección 4 en el layout, dejar la etiqueta actual del KPI de `page.tsx`
("Pendientes de confirmación", línea 167) sin cambios sería confuso — dos números de "pendientes"
distintos visibles a la vez (uno acotado al día, otro global) bajo el mismo nombre. Se propone
renombrar únicamente la etiqueta visible:

| Antes | Después |
|---|---|
| "Pendientes de confirmación" | "Pendientes de este día" (o "Pendientes de hoy" cuando `isSelectedDateToday`, mismo patrón condicional que ya usan las otras 2 KpiCard de esa fila, línea 160/164) |

`computeDashboardKpis` (`booking-lookups.ts`) no cambia — sigue siendo, correctamente, un cálculo
acotado al día; solo se corrige el texto para que conviva sin ambigüedad con el badge global del
sidebar.

---

## 8. Feedback visual — decisión deliberada de NO usar un toast

### 8.1. Por qué

Un toast/snackbar global sería la solución más obvia, pero:
1. **No existe ningún primitivo de toast instalado hoy.** `components/ui/` solo tiene
   `button`/`data-table`/`dialog`/`hover-card`/`popover` (verificado por listado directo). El
   paquete `radix-ui` ya instalado (`package.json`, única entrada del ecosistema Radix) **no
   incluye** el submódulo de toast (`find node_modules/radix-ui/dist -iname "*toast*"` → vacío,
   verificado). Añadir uno (sea `sonner` o el toast propio de shadcn) sería una dependencia npm
   nueva.
2. Root `CLAUDE.md` sección 4, punto 2, exige aprobación explícita del founder ("Aprobado") antes
   de instalar cualquier dependencia nueva — este blueprint no puede ni debe asumir esa aprobación
   de antemano solo para resolver un feedback visual que tiene una solución igual de buena sin
   dependencias nuevas.
3. Es además consistente con un principio que `08d` ya fijó para los banners de error (sección
   10.2): "siempre inline, ... nunca un toast que desaparece solo" — la misma filosofía se extiende
   aquí a la confirmación de éxito, no solo al error.

### 8.2. Qué se hace en su lugar

La micro-confirmación inline ya especificada en las secciones 5.3 y 6 — texto corto, en el propio
punto donde ocurrió la acción (la tarjeta o el `HoverCard`), en el token de color del nuevo estado
(`--status-confirmed-foreground` / `--status-cancelled-foreground`), sin fondo ni animación de
entrada/salida más allá de la que ya provee `prefers-reduced-motion`. Cero dependencias, cero
aprobación pendiente, cero riesgo de que el mensaje desaparezca antes de que el Operator lo lea
(sección 6 ya cubre el caso del `HoverCard` que se cerraría solo).

---

## 9. Inventario de componentes (estados)

| Componente | Estados especificados | Sección | ¿Nuevo o existente? |
|---|---|---|---|
| `BookingCard` (Agenda) | default, armado-rechazo, micro-confirmación, error (revertido) | 5 | Existente, extendido |
| `PendingActionsHoverCard` (Calendario) | oculto (no-PENDING), default, armado-rechazo, micro-confirmación, mantenido-abierto | 6 | Nuevo bloque dentro de `HoverCardContent` existente |
| `SidebarPendingBadge` | oculto (count=0), visible expandido, visible colapsado (insignia superpuesta) | 4 | Nuevo |
| `KpiCard` "Pendientes de este día" | sin cambio de estados, solo etiqueta | 7 | Existente, texto corregido |

---

## 10. Accesibilidad

- **Sin información solo por color:** el badge del sidebar lleva número + `sr-only` con la frase
  completa (sección 4); el estado armado de "Rechazar" es un cambio de texto completo del botón
  (`"¿Rechazar esta solicitud?"`), no solo un cambio de color.
- **Foco visible:** todos los botones nuevos (`Rechazar`, `Sí, rechazar`, `No, mantener`) heredan
  `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`, mismo patrón que el
  resto de `Button` en la app — cero clase nueva de foco.
- **`aria-live` en la micro-confirmación:** el texto "✓ Solicitud rechazada"/"✓ Solicitud
  confirmada" se marca `aria-live="polite"` para que un lector de pantalla lo anuncie sin robar el
  foco — coherente con que no es un error (que sí usaría `role="alert"`, ya reservado para
  `actionError`).
- **Estado armado reversible por teclado:** `Escape` revierte el armado de "Rechazar" (sección
  5.3), igual que cualquier patrón de confirmación inline accesible esperado.
- **El realce de "ir a la más antigua" (sección 4) no depende de animación** para ser percibido —
  es un `ring` estático, visible también bajo `prefers-reduced-motion: reduce`.
- **Gestión de foco al aterrizar en la reserva objetivo:** al navegar desde el badge del sidebar,
  el foco se mueve programáticamente a la tarjeta realzada (`tabIndex={-1}` + `.focus()`, mismo
  patrón que `08d` sección 11 ya especificó para el portal), para que un usuario de teclado/lector
  de pantalla no tenga que buscarla manualmente tras el salto de página.

---

## 11. Preguntas abiertas / riesgos para Developers antes de construir

1. **Fetch propio del sidebar.** `DashboardSidebar` pasa de ser puramente presentacional a hacer un
   `GET /api/bookings?status=PENDING` propio. Queda a criterio de Developers si conviene una
   cadencia de refresco (ej. poll cada 30-60s) para que una solicitud nueva del Portal Público
   (Hito 8) aparezca sin recargar la página — este documento no fija un número, solo señala la
   necesidad, ya que es una decisión de arquitectura de datos, no de diseño visual.
2. **Actualización optimista (sección 5.4) es un requisito de este blueprint, no una sugerencia** —
   el founder pidió explícitamente "rápida y fluida"; esperar la red antes de repintar contradice
   ese criterio. Si Developers encuentra una razón técnica de peso para no poder hacerlo así, debe
   volver a Diseño antes de degradarlo silenciosamente a la espera actual.
3. **Simetría pendiente con `CONFIRMED → CANCELLED`** (tabla de la sección 5.2): este blueprint
   deja ese botón "Cancelar" sin el paso de confirmación armado, porque el founder acotó el pedido
   a solicitudes `PENDING`. Si en la práctica cancelar una cita ya confirmada también resulta
   sensible (afecta igualmente a un cliente real, solo que ya había recibido una respuesta
   positiva), es candidato directo para una revisión de Diseño futura — no se resuelve aquí para no
   ampliar el alcance sin permiso.
4. **Revisión futura de la Opción 1 si el volumen crece** (riesgo honesto documentado en la
   sección 2): si el número de `PENDING` simultáneos supera lo que un badge+atajo puede absorber
   con comodidad (orden de magnitud sugerido, no un umbral duro: más de ~15-20 pendientes a la vez,
   repartidos en varios días), revisar si una bandeja dedicada deja de ser sobre-ingeniería y pasa
   a ser necesaria. No es una acción de este hito.
5. **`GET /api/bookings?status=PENDING` sin paginación** (mismo patrón que el resto de la app, sin
   límite hoy) — si el volumen del punto 4 se materializa, el propio fetch del badge también sentirá
   esa presión antes que la UI; otra razón para que el punto 4 sea una revisión conjunta de Diseño y
   Developers, no solo de Diseño.

---

## Checklist de calidad de este documento

- [x] Las 2 opciones pedidas por el founder se evaluaron explícitamente, con tabla comparativa y una
  recomendación final justificada — no una lista neutra (sección 2).
- [x] La distinción visual `PENDING` reutiliza el color fijo `--status-pending` ya existente en
  ambas vistas — cero token nuevo, cero justificación de excepción necesaria (sección 3).
- [x] El flujo exacto de clics para aceptar (1) y rechazar (2, con paso de confirmación) está
  especificado con wireframes ASCII (secciones 5.3, 6).
- [x] El feedback visual inmediato tras la acción está especificado (optimista + micro-confirmación
  inline), con la decisión de NO usar toast justificada contra la gobernanza de dependencias del
  `CLAUDE.md` raíz, sección 4 (sección 8).
- [x] El badge/contador de "N pendientes" en un punto fijo del layout (sidebar) está especificado,
  incluido su comportamiento accionable y su estado colapsado (sección 4).
- [x] Terminología agnóstica de nicho respetada en todo el documento (`Tenant`/`Operator`/
  `Booking`/`Resource`/`Service`) — ningún término de nicho introducido.
- [x] Cero archivo de `apps/web` tocado — solo especificación.
- [x] Auditoría honesta de lo que ya existe antes de proponer nada nuevo (sección 1), evitando
  reconstruir el 80% del flujo que la Vista Agenda ya resuelve.
- [x] Riesgos y preguntas abiertas documentados sin ocultar el punto débil real de la opción
  recomendada (secciones 2 y 11).
