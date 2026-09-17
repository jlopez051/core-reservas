## CTO memo — hito8-fase3-frontend-location (decisión de arquitectura, pre-implementación)

### Finding / impacto de negocio

**Veredicto: `apps/web` con nuevo route group `(public)`, confirmando la preferencia del founder** —
pero no por ratificación simple. Encontré **dos riesgos técnicos concretos** que la opción del founder
no mitiga por sí sola sin trabajo adicional explícito. Ninguno de los dos es motivo para una app
separada: ambos se cierran con guardarraíles de bajo coste (una corrección de `matcher`, una regla de
slugs reservados, una regla de lint de límites de import) — no con un segundo `package.json`, un segundo
pipeline de build/despliegue, ni duplicación del árbol de tokens de `globals.css` (que el propio `08d`,
sección 0, señala como la alternativa "no se permite un sistema de theming paralelo").

**Riesgo 1 — `proxy.ts` rompería el portal público para el 100% del tráfico real si no se toca.**
`apps/web/proxy.ts` (línea 29) usa un `matcher` tipo denylist: "protege todo excepto `/login`, `/api` y
estáticos". Es correcto hoy porque solo existe una superficie (`(dashboard)`) y la asunción implícita —
"todo lo que no está en la lista de excepciones es una ruta del dashboard que necesita cookie" — es
verdadera. En cuanto se añada `(public)/[slug]/`, esa asunción se vuelve falsa: una visita anónima a
`/{slug}` (el 100% del tráfico esperado — nadie que llega desde un enlace de WhatsApp compartido por el
negocio tiene la cookie `core_reservas_session` de un `Operator`) cae en la rama `!hasSessionCookie` y
es redirigida a `/login`. No es una fuga de datos — `proxy.ts` no comparte estado entre superficies, solo
decide a dónde redirigir — pero es un bloqueo funcional total del Hito 8 completo si se despliega sin
corregirlo. Debe corregirse en el mismo PR que introduce el route group, no después.

**Riesgo 2 — colisión de namespace entre rutas estáticas del dashboard y el slug dinámico del portal.**
Verifiqué el árbol real de `apps/web/app/(dashboard)/`: existen ya las rutas raíz estáticas `/clients`,
`/resources`, `/services`, `/settings`, `/team` (además de `/` y `/login`). El spec de Diseño (`08d`,
sección 0) y el de Marketing (`08c`, sección 2) asumen `core-reservas.com/{slug}` — un slug de tenant
**también a nivel raíz**. Next.js App Router resuelve una ruta estática con prioridad sobre una ruta
dinámica del mismo nivel, sin importar el route group: un tenant cuyo `slug` coincida literalmente con
`team`, `settings`, `clients`, `resources` o `services` queda **permanentemente inalcanzable** en su
portal público — Next.js serviría siempre la página del dashboard, nunca la del tenant, sin error visible
para nadie hasta que ese negocio real lo reporte. **Esto no es un argumento a favor de la app separada**:
el mismo conflicto de espacio de nombres existe igual si el portal vive en una segunda app Next.js
publicada bajo el mismo dominio y el mismo nivel de path (que es exactamente lo que `08c`/`08d` piden,
`core-reservas.com/{slug}`, no un subdominio); solo desaparecería con una decisión de URL distinta
(subdominio, o un prefijo tipo `/r/{slug}`), que está fuera del alcance de esta revisión — es una decisión
de Marketing/founder ya tomada en `08c`, no algo que yo deba revertir aquí. Lo que sí es mi responsabilidad
técnica es señalar que la decisión de URL actual exige una salvaguarda de datos explícita (ver
Recomendación) independientemente de dónde viva el código del portal.

**(b) Bundle/performance — riesgo real pero acotado, ya aislado por defecto salvo disciplina de imports.**
Confirmé en `apps/web/package.json` que `@tanstack/react-table@9.2.4`, `react-big-calendar@1.20.0`,
`react-day-picker@10.0.1` y `date-fns@4.4.0` son dependencias reales ya instaladas para el dashboard
interno (dashboard de calendario de Hito 7, tablas de datos). El code-splitting automático por ruta de
Next.js App Router construye el grafo de cada bundle a partir de sus imports reales — si ningún archivo
bajo `app/(public)/**` importa (ni transitivamente) nada de `app/(dashboard)/**` o `components/dashboard/**`,
esas dependencias pesadas **no** llegan al bundle del cliente móvil anónimo, sin configuración adicional.
Pero esto no es una garantía automática del framework: Next.js no tiene un mecanismo nativo que impida a un
developer importar `components/dashboard/calendar/TimeGrid.tsx` (o `react-big-calendar` directamente) desde
una pantalla del portal porque "ya está hecho y se parece a lo que necesito". Es 100% disciplina de import,
no aislamiento estructural — necesita una regla de lint explícita (ver Recomendación), no solo una
convención verbal.

**(c) Velocidad de entrega.** Una segunda app Next.js en el monorepo implica, con certeza y desde el día 1:
un `package.json` nuevo en `workspaces` (`root/package.json` línea 6-9), scripts `dev:*`/`build:*`/`lint:*`
nuevos, un pipeline de build/lint/despliegue nuevo, y — el coste más peligroso — una copia literal de
`app/globals.css` que debe mantenerse en sincronía manual con el original en cada cambio de tokens (el
propio `08d` señala este riesgo en su sección 0 sin resolverlo: "debe copiarse literalmente... no se
permite un sistema de theming paralelo", pero no hay ningún mecanismo de build que fuerce esa sincronía;
sería drift garantizado tarde o temprano). Frente a eso, los dos riesgos de (a) son reales pero se cierran
con cambios acotados y de una sola vez, no con una carga operativa recurrente.

---

### Options / tradeoffs

- **`apps/web` + route group `(public)` (recomendado):** cero coordinación de segundo pipeline, reutilización
  literal (no copiada) de `globals.css`/`lib/contrast.ts`, aislamiento de superficie ya garantizado por
  React/Next (route groups son subárboles de render independientes que solo comparten `app/layout.tsx`
  raíz — sin `SessionProvider`, sin contexto de React, sin estado compartido entre `(dashboard)` y
  `(public)` más allá de HTML/body/fuentes). Tradeoff: exige corregir `proxy.ts` (Riesgo 1), añadir una
  validación de slugs reservados en `apps/api` (Riesgo 2) y una regla de lint de límites de import (b) —
  ningún cambio de gran tamaño, pero los tres son condiciones de aceptación, no "nice to have".
- **App Next.js separada en el monorepo (`apps/portal`):** aislamiento de bundle "gratis" por construcción
  (no hay árbol de código compartido que un import accidental pueda alcanzar) y el Riesgo 1 desaparece
  (`proxy.ts` del dashboard nunca ve tráfico del portal si está en otro puerto/servicio). Pero el Riesgo 2
  (colisión de namespace) **no desaparece** si ambas apps comparten dominio y nivel de path como pide `08c`
  — necesitaría su propia capa de enrutamiento (reverse proxy o Vercel rewrites) con el mismo problema de
  mantener una lista de rutas reservadas en sincronía, ahora repartida entre dos repos de configuración en
  vez de uno. Suma con certeza: segundo `package.json`, tokens de `globals.css` duplicados y sujetos a
  drift, segundo pipeline de lint/build/despliegue, curva de coordinación para cualquier cambio de marca
  blanca que toque ambos lados (ej. un nuevo `--status-*` token).

---

### Recomendación

Proceder con `apps/web` + route group `(public)`. Estructura exacta:

```
apps/web/
├── proxy.ts                        # MODIFICADO — ver salvaguarda 1
├── app/
│   ├── layout.tsx                  # sin cambios — único layout compartido (html/body/fuentes)
│   ├── globals.css                 # + los 2 tokens aditivos de 08d §2.2 (--error-surface, --status-pending-ring)
│   ├── (auth)/login/page.tsx
│   ├── (dashboard)/                # sin cambios de estructura
│   │   ├── layout.tsx              # guardia real: getCurrentOperator() + redirect('/login')
│   │   ├── page.tsx
│   │   ├── clients/, resources/, services/, settings/, team/
│   └── (public)/
│       └── [slug]/
│           ├── layout.tsx          # NUEVO — resuelve tenant vía DTO público, inyecta
│           │                       #   --brand-primary/--brand-on-primary con la MISMA
│           │                       #   getAccessibleBrandColors(), NUNCA llama a
│           │                       #   getCurrentOperator() ni monta <SessionProvider>
│           └── page.tsx            # NUEVO — máquina de estados de los 4 pasos (Client Component)
├── components/
│   ├── ui/                         # shadcn base (Button, etc.) — reutilizable por ambas superficies
│   ├── dashboard/                  # dashboard-only
│   └── public/                     # NUEVO — ServiceCard, TimeSlotChip, ResourceChip, StatusBadge, ErrorBanner
└── lib/
    ├── api-server.ts               # + getPublicTenantBySlug()/getPublicServices()/getPublicResources()
    │                                #   (nuevas funciones; getCurrentOperator/getTenantBranding quedan
    │                                #   dashboard-only, nunca llamadas desde (public))
    ├── contrast.ts                 # sin cambios — reutilizada tal cual por los dos layouts
    └── session-context.tsx         # dashboard-only
```

**Salvaguardas obligatorias (criterios de aceptación técnicos de esta tarea, no opcionales):**

1. **`proxy.ts` — de denylist implícito a allowlist explícito.** El `matcher` deja de asumir "todo lo no
   listado es del dashboard" y enumera explícitamente los segmentos raíz que sí protege: `/`, `/clients/:path*`,
   `/resources/:path*`, `/services/:path*`, `/settings/:path*`, `/team/:path*` (y cualquier ruta nueva bajo
   `(dashboard)/`). Todo lo demás — incluido `/{slug}` del portal — deja de tocar la lógica de
   `hasSessionCookie`. Añadir a `apps/web/CLAUDE.md`: "cualquier ruta nueva bajo `(dashboard)/` se añade al
   `matcher` de `proxy.ts` en el mismo PR" — es una lista exhaustiva a mantener a mano precisamente porque
   ahora el espacio de rutas raíz es compartido con slugs de tenant.
2. **Blocklist de slugs reservados en `apps/api`.** Añadir a la validación de creación/edición de `Tenant`
   (`validation/tenant.rules.ts` o equivalente) un rechazo explícito si `slug` coincide con cualquier
   segmento raíz reservado del dashboard (`login`, `clients`, `resources`, `services`, `settings`, `team`,
   y cualquiera futuro). Esto cierra el Riesgo 2 en el origen del dato, no en el routing — es la única
   fuente de verdad que sigue siendo correcta aunque cambie la implementación de frontend en el futuro.
   Nota: esto toca una regla de validación existente, no autenticación/encriptación/middleware de seguridad
   ni un endpoint nuevo — no debería requerir el gate de aprobación de la sección 4 de `/CLAUDE.md` raíz,
   pero lo señalo explícitamente para que el founder lo confirme si prefiere tratarlo como tal.
3. **Regla de lint de límites de import.** Un `no-restricted-imports`/`import/no-restricted-paths` en el
   ESLint de `apps/web` que prohíba, desde cualquier archivo bajo `app/(public)/**` o `components/public/**`:
   imports de `app/(dashboard)/**`, `components/dashboard/**`, `lib/session-context`, `lib/api-server`'s
   `getCurrentOperator`/`getTenantBranding`, y los paquetes `react-big-calendar`, `@tanstack/react-table`,
   `react-day-picker`. Esto convierte la disciplina de "el portal no importa nada del dashboard" en algo que
   falla el build, no en una convención que dependa de que cada developer se acuerde.
4. Los 2 tokens nuevos de `08d` sección 2.2 (`--error-surface`, `--status-pending-ring`) se añaden al mismo
   bloque `:root`/`.dark` de `app/globals.css` — nunca a un archivo de estilos local del portal (ya
   especificado por Diseño, lo confirmo como criterio técnico).

Con estas 4 salvaguardas, la separación de route groups de Next.js App Router **sí es garantía suficiente**
para el aislamiento de sesión/contexto de React pedido en (a) — la pregunta original — porque ese
aislamiento ya lo da la arquitectura de árboles de React de Next.js por construcción; lo que NO daba por sí
sola era el enrutamiento (Riesgos 1 y 2) ni el aislamiento de bundle (necesita la regla de lint del punto 3).

---

### Authority / scope

Decisión puramente técnica de arquitectura — no toca autenticación, encriptación ni middleware de seguridad
existente (la salvaguarda 1 reescribe el `matcher` de `proxy.ts`, que ya es explícitamente "solo verifica
presencia de cookie", no la lógica de verificación de JWT; la salvaguarda 2 es una regla de validación de
formato de dato, análoga a las ya existentes para `slug` en `tenant.rules.ts`). Ningún endpoint nuevo, sin
dependencias nuevas, sin migraciones. Si el founder o developers consideran que la salvaguarda 1 o 2 caen
bajo los approval gates de la sección 4 de `/CLAUDE.md` raíz (puntos 3 o 4) por tocar código de
enrutamiento/seguridad adyacente, deben tratarse como tal antes de implementar — lo señalo explícitamente
para no asumir esa autoridad yo mismo.

### Work product

- Este memo: `docs/hitos/cto-memo-hito8-fase3-frontend-location.md`.
- Fuentes revisadas (sin modificar): `apps/web/proxy.ts`, `apps/web/next.config.ts`,
  `apps/web/app/(dashboard)/layout.tsx`, `apps/web/package.json`, `apps/web/app/` (árbol real de rutas,
  vía `find`), `apps/api/src/middleware/resolve-public-tenant.ts`, `package.json` raíz,
  `docs/hitos/06_dashboard_skeleton.md`, `docs/hitos/08c_fase3_marketing_strategy.md`,
  `docs/hitos/08d_fase3_design_spec.md`, commits recientes (`0e71353`, `fb7405e`, `a2dbbbe`, `7f6f553`).

### Evidence

| Check | Estado | Método | Resultado |
|---|---|---|---|
| `proxy.ts` matcher intercepta rutas nuevas fuera de `/login`, `/api`, estáticos | PASS (hallazgo confirmado) | Lectura directa de `apps/web/proxy.ts` líneas 18-39 | Denylist confirmado; `/{slug}` caería en la protección sin corrección |
| Colisión real entre rutas del dashboard y slug raíz del portal | PASS (hallazgo confirmado) | `find apps/web/app -maxdepth 3 -type d` | Confirmadas `/clients`, `/resources`, `/services`, `/settings`, `/team` como segmentos raíz estáticos existentes |
| Dependencias pesadas del dashboard realmente instaladas (riesgo de bundle) | PASS (hallazgo confirmado) | Lectura directa de `apps/web/package.json` | `react-big-calendar@1.20.0`, `@tanstack/react-table@9.2.4`, `react-day-picker@10.0.1`, `date-fns@4.4.0` confirmados como dependencias reales, no hipotéticas |
| Route groups de Next.js aíslan árbol de React/contexto salvo layout raíz compartido | PASS | Lectura de `app/(dashboard)/layout.tsx` + comportamiento documentado de App Router (un solo `layout.tsx` raíz, cada route group con el suyo propio) | `(dashboard)/layout.tsx` es el único punto que monta `SessionProvider`; un `(public)/[slug]/layout.tsx` nuevo no lo heredaría al ser un subárbol de route group distinto |
| Código real del route group `(public)` y de la regla de lint propuesta | NOT RUN | — | No implementado — esta revisión es de arquitectura, no de código (mandato explícito de esta tarea) |

### Tradeoffs / residual risks

- La blocklist de slugs reservados (salvaguarda 2) es una lista mantenida a mano — si developers añaden una
  ruta nueva bajo `(dashboard)/` y olvidan añadirla también ahí y al `matcher` de `proxy.ts`, el riesgo de
  colisión reaparece silenciosamente para ese segmento nuevo. Mitigación parcial ya incluida (nota en
  `apps/web/CLAUDE.md`), pero sigue siendo un proceso manual, no un chequeo automático en CI.
- La regla de lint de límites de import (salvaguarda 3) previene imports directos; no previene que alguien
  copie/pegue el contenido de un componente pesado del dashboard dentro de `components/public/` sin
  importarlo — eso seguiría siendo detectable solo por revisión de código, no por tooling.
- Esta decisión no resuelve ni intenta resolver la pregunta de negocio abierta en `08c` sección 6 (falta de
  notificación automática al cliente cuando se confirma la reserva) — queda fuera de alcance de esta
  revisión de arquitectura de frontend.

### CEO handoff

Registrar en el tracker la tarea `hito8-fase3-frontend-portal` (departamento `developers`, `dependsOn:
["hito8-fase2-public-booking-write"]`), con acceptance poblado con las 4 salvaguardas de la sección
"Recomendación" de este memo más el contrato visual completo de `docs/hitos/08d_fase3_design_spec.md`.
Antes de implementar, developers debe confirmar con el founder si las salvaguardas 1 (reescritura del
`matcher` de `proxy.ts`) y 2 (nueva regla de validación de `slug` en `apps/api`) requieren el "Aprobado"
explícito de la sección 4 de `/CLAUDE.md` raíz (ver "Authority/scope" arriba) antes de tocar esos archivos.

### Founder decision needed

Ninguna decisión de negocio pendiente sobre la ubicación del frontend — el veredicto técnico confirma la
preferencia ya expresada. Pendiente únicamente confirmar (founder o CEO en su nombre) si las salvaguardas 1
y 2 se tratan como cambios sujetos a approval gate explícito antes de que developers las implemente, dado
que tocan (de forma aditiva, no destructiva) el archivo de enrutamiento de sesión y una regla de validación
de datos existentes.
