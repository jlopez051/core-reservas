# Blueprint de Arquitectura Visual Conjunto — Hito 16

Síntesis del CEO de las 4 piezas del Task Force (2026-09-28): `16a` Diseño, `16b` Marketing (CRO/copy), `16c` Developers (viabilidad técnica), `16d` Finance (KPIs de la sección "Finanzas"). Ningún código tocado en ningún momento de esta ronda. Recomendación conjunta, no decisión — el founder da la luz verde.

## 0. Veredicto en una frase

**Viable, con 2 correcciones técnicas al Blueprint de Diseño, 3 ajustes de conversión, y un gate futuro pendiente (imagen de portada del Tenant).** Ningún departamento objetó nada en bloque. Es una evolución de lo que ya está en producción (Dirección 1 "Recibo", Hito 10-13), no una reconstrucción desde cero.

## 1. Visión premium (Diseño, `16a`)

Diagnóstico honesto de por qué el sistema se siente "utilitario plano": tarjetas de KPI idénticas sin jerarquía (`KpiCard`, panel principal) y tablas rígidas de listado (`DataTable`, Recursos) — verificado por el CEO línea a línea. La propuesta no busca "más decoración", busca jerarquía deliberada: el peso visual debe reflejar importancia, no repetirse igual en todas partes.

## 2. Portal Público — editorial / split-screen

- **Solo en escritorio ancho (≥1280px).** En móvil, el portal sigue siendo exactamente el recibo actual de `10a`/`12d`, sin tocar.
- **Ajuste de Marketing, adoptado:** la columna del formulario no debe caer por debajo del contenedor de 960px que `10a` ya define como ancho de escritorio — riesgo de fricción real, no una sensación (`16b` §origen).
- **Riesgo real, sin resolver: `Tenant` no tiene ningún campo de imagen de portada** (verificado por el CEO contra `prisma/schema.prisma`: solo `logoUrl`/`primaryColor`/`secondaryColor`). Añadirlo requiere una migración futura — **gate 4.1, no implementado, no aprobado**. Mientras tanto, un fallback tipográfico a partir del nombre del negocio, teñido con el color de marca.
- **Ajuste de Marketing, adoptado:** ese fallback tipográfico necesita un techo de peso visual explícito para nombres de negocio largos (60+ caracteres), o puede pesar más que el propio CTA.

## 3. Dashboard — "Bento Box"

Alta densidad, bajo ruido: la unidad de composición pasa de "tarjeta idéntica" a "celda cuyo tamaño es la jerarquía". Glassmorphism restringido a overlays temporales (p. ej. un command palette), **explícitamente prohibido en paneles permanentes** — razón técnica real: el contraste no se puede garantizar de forma fiable contra un color de marca arbitrario por detrás del cristal.

## 4. Sección nueva "Finanzas" (Finance, `16d`)

Vista de analítica del propio negocio del cliente (no de Core Reservas como empresa), dentro del Dashboard, siguiendo el patrón Bento Box como sub-rejilla de datos:

| KPI | Calculable hoy | Limitación honesta |
|---|---|---|
| Proyección de ingresos (`Booking` `CONFIRMED`) | Sí | Sin campo de moneda en `Tenant`; se etiqueta "unidades de precio", nunca un símbolo inventado |
| Matriz de popularidad/**ingreso generado** por `Service` | Sí | Nunca llamarlo "rentabilidad": no hay ningún campo de coste en el esquema |
| Recurrencia de clientes | Sí, sin limitaciones | Ventana de 90 días, parámetro razonado, debe ser configurable |
| Alertas de inactividad/churn (cliente y negocio) | Sí | Falsos positivos posibles en clientes estacionales genuinos |

**Riesgo transversal a las 4 métricas:** el propio negocio controla `Booking.status` sin verificación externa — cualquier analítica que dependa de `COMPLETED` hereda ese riesgo de manipulación, ya señalado también en `15b` para el modelo de comisión.

Mejora futura sugerida por Finance, **no ejecutada, pendiente de decisión**: `Tenant.currencyCode` (migración, gate 4.1).

## 5. Sistema de 3 "Moods"

| Mood | Personalidad | Riesgo señalado |
|---|---|---|
| **Contemporáneo** | Preciso, frío, evolución directa de lo ya construido en `10a` | — |
| **Editorial** | (definido en `16a`, ver documento completo) | — |
| **Artesanal** | Cálido, con textura, esquinas asimétricas deliberadas — cubre un hueco que no existía en `10a` | El más caro de construir técnicamente (ver §6) |

**No negociable en los tres:** el color sigue derivándose al 100% de `getAccessibleBrandColors()` por `Tenant`. *"El Mood decide la forma, el Tenant decide siempre el color."* Verificado por el CEO: la regla es coherente con el mecanismo real de marca blanca ya en producción.

**Ajuste de Marketing, adoptado y con prioridad alta:** la tabla de Diseño asocia cada Mood a un tipo de negocio (p. ej. Contemporáneo → clínicas/consultorías, Artesanal → barberías/tatuajes). Verificado por el CEO: esa tabla existe tal cual en `16a`. Marketing tiene razón en marcarlo como riesgo real: **ese mapeo sector→Mood no debe filtrarse nunca al selector que ve el negocio ni al copy de venta** — reintroduciría exactamente la lógica de nicho que el producto lleva prohibida desde el `CLAUDE.md` raíz y que `15a` usa como argumento de venta contra Booksy.

**Regla de copy no negociable, válida en los 3 Moods (Marketing):** el copy nunca cambia de texto por Mood — la calidez es visual, no léxica. Techo de longitud de frase, cero autoelogio, cero jerga.

## 6. Viabilidad técnica (Developers, `16c`)

**Dos correcciones factuales al Blueprint de Diseño, verificadas por el CEO contra el código real:**

1. **No existen hoy tokens de movimiento** (`--duration-fast`, `--ease-out`) en `globals.css` — Diseño asumía que sí. Construir la capa táctil por Mood es trabajo desde cero, no un reescalado de algo existente.
2. **`next/font/google` no admite carga dinámica por Tenant** — es una macro de tiempo de compilación (confirmado en `app/layout.tsx`), no una elección en tiempo de ejecución. El requisito de "cargar solo la fuente del Mood activo" exige autohospedar manualmente las 3 tipografías, no una extensión trivial.

**Dónde vive todo:**
- El Mood elegido por un Tenant vive en `Tenant.configJson` (ya existe, `Json? @default("{}")`) — **sin migración, sin gate.**
- Solo la imagen de portada del §2 necesita el gate 4.1 futuro.
- Sin `tailwind.config.*` (Tailwind v4, `@theme inline`): un único token `--radius` deriva hoy toda la escala de bordes — **suficiente para Contemporáneo y Editorial, insuficiente para las esquinas asimétricas de Artesanal**, que necesita tokens nuevos por esquina.
- El espaciado por Mood es la pieza de mayor superficie de cambio real: no hay ningún `--space-*` hoy, hay que tocar clases de Tailwind componente a componente.

**Límites de rendimiento propuestos:** solo `transform`/`opacity` para animaciones, duraciones máximas acotadas, prohibido animar layout/reflow o listas largas sin virtualización, `prefers-reduced-motion` sin excepción en ningún Mood (extiende el patrón ya usado en `12d`, no lo inventa).

## 7. Puntos de fricción entre departamentos (resueltos por revisión cruzada, no ocultados)

- Developers corrigió 2 afirmaciones técnicas de Diseño (§6). No cambia la viabilidad general de la propuesta, sí su coste real: construir la capa táctil y la tipografía autohospedada es más caro de lo que el Blueprint original daba a entender.
- Marketing recomienda confirmar que los "P0 de conversión" del portal actual (decir "hoy" explícitamente, navegación atrás, error de red distinguible) están resueltos antes de invertir en 3 sistemas de Mood sin validar con clientes reales. **El CEO verificó que al menos el error de red ya está construido y en producción desde el Hito 12 M5** (`LoadError` en `step1-service.tsx`) — la recomendación de Marketing sigue siendo válida como principio de secuencia, pero no se parte de cero.

## 8. Secuencia de implementación propuesta (sin ejecutar nada)

| Fase | Contenido | Gate |
|---|---|---|
| 0 | Diseño cierra el contrato exacto de tokens por Mood (valores concretos, no solo el sistema) | Ninguno |
| 1 | Motor de Mood: atributo `data-mood` + custom properties, compatible con `getAccessibleBrandColors`; selector de Mood en `/settings` leyendo/escribiendo `Tenant.configJson` | Ninguno (sin migración) |
| 2 | Autohospedado de las 3 tipografías (decisión de qué fuentes reales, ahora sí con nombres concretos) | Ninguno, pero requiere elegir licencias |
| 3 | Capa táctil (tokens de movimiento desde cero) + Dashboard Bento Box | Ninguno |
| 4 | Portal split-screen editorial (bloqueado hasta que se resuelva §2) | **Gate 4.1** si se añade imagen de portada |
| 5 | Sección "Finanzas" (`16d`), UI dentro del patrón Bento | Ninguno para las 4 métricas base; **gate 4.1** si se añade `currencyCode` |

## 9. Decisiones que necesito de usted

1. **¿Aprueba la dirección general** de este Blueprint como base para empezar a construir?
2. **Imagen de portada del negocio (gate 4.1):** ¿aprueba la migración, o el Portal editorial se lanza primero solo con el fallback tipográfico?
3. **Campo de moneda (`currencyCode`, gate 4.1):** ¿aprueba, o "Finanzas" se lanza mostrando "unidades de precio"?
4. **Tipografías reales** para los 3 Moods — ninguna se ha propuesto todavía a propósito (restricción suya). Cuando apruebe la dirección, delego esa elección concreta a Developers/Diseño en la Fase 2.
5. **Secuencia:** ¿de acuerdo con el orden de fases de §8, o prefiere otro orden (por ejemplo, "Finanzas" antes que los Moods)?

## 10. Riesgos generales, sin suavizar

- Ninguna pieza de este Blueprint se ha probado con un cliente real todavía — coherente con la pausa estratégica del Hito 15.
- El mapeo sector→Mood (§5) es un riesgo de posicionamiento real si se implementa sin cuidado.
- La capa táctil y la tipografía autohospedada son más caras de lo que Diseño estimó inicialmente (§6).
- Las 4 métricas de "Finanzas" heredan el mismo riesgo de manipulación por el propio negocio que ya afecta al modelo de precios por comisión (`15b`).
