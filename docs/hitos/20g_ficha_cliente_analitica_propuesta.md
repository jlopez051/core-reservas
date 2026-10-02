# Hito 20g: vista de análisis por cliente

Estado: **aprobada por Juan el 2026-10-02 e implementada** (ver §6). Fecha: 2026-10-02. Amplía la ficha `/clients/[id]` de las Fases 1 y 2A (`20a`, `20e`).
Petición de Juan del 2026-10-02: "una vista personalizada de cada cliente donde aparezcan todas las métricas y
análisis acerca de ese cliente en concreto".

## 0. Punto de partida

- La ficha ya muestra 8 KPIs, el historial, notas, etiquetas, comunicaciones y privacidad. Todo está en una sola
  página larga.
- Todos los datos salen de `Booking`: estado, fecha y hora, servicio, recurso, precio, cuándo se creó y cuándo cambió
  por última vez. **No hay hora de llegada real**, así que la puntualidad no se puede medir (ver §4).
- Finanzas ya tiene gráficos propios (barras de ingresos, mapa de calor de demanda) hechos sin librería. La vista de
  cliente los reutiliza extrayéndolos a componentes compartidos, sin duplicarlos.
- La composición visual (tipografía, paleta, sidebar) la fija el hilo "Rediseño visual con Moods". Esta vista usa sus
  tokens y componentes; no define estilos propios.

Sin migración, sin dependencias y sin endpoints públicos: un endpoint autenticado nuevo o la ampliación de
`GET /api/crm/users/:id`.

## 1. Organización de la pantalla

Cabecera fija (nombre, segmento, avisos "Poco fiable" / "Datos eliminados", contacto, etiquetas, "Nueva reserva") y
cuatro pestañas debajo:

| Pestaña | Contenido |
|---|---|
| **Resumen** | 4 cifras clave + "Próxima visita esperada" + comparativa con el negocio. Lo que se mira en 5 segundos. |
| **Análisis** | Evolución mensual, hábitos (día y hora), servicios y recursos, fiabilidad. |
| **Historial** | Tabla de reservas actual, con filtro por estado. |
| **Notas y privacidad** | Notas internas, comunicaciones, consentimiento y supresión. |

## 2. Métricas

### Resumen
- **Valor:** gasto total, gasto de los últimos 12 meses, ticket medio.
- **Valor estimado a 12 meses:** ticket medio × visitas al año a su ritmo actual. Se muestra como "estimación" y
  solo con 3 o más visitas.
- **Relación:** cliente desde, nº de visitas, frecuencia media.
- **Próxima visita esperada:** última visita + su frecuencia media, con estado "a tiempo", "se retrasa X días" o
  "tiene reserva el {fecha}". Es la versión individual del riesgo de abandono: compara al cliente con su propio
  ritmo, no con un umbral fijo.
- **Comparativa con el negocio:** "Gasta más que el X % de tus clientes" y su ticket medio frente al del negocio.

### Análisis
- **Evolución:** visitas y gasto por mes de los últimos 12 meses (barras, mismo componente que Finanzas).
- **Hábitos:** día de la semana y franja horaria preferidos (mapa de calor pequeño, mismo componente que la demanda
  de Finanzas) y antelación media con la que reserva (desde que crea la reserva hasta la cita).
- **Servicios y recursos:** reparto en % de servicios y de recursos, y el último servicio que probó por primera vez.
- **Fiabilidad:** tasa de cancelación, tasa de no presentado, ausencias en 12 meses y antelación media de las
  cancelaciones (aproximada con la fecha del último cambio de la reserva).

## 3. Implementación prevista

- Reglas puras nuevas en `apps/api/src/validation/crm-insights.rules.ts`, con tests, sobre los mismos datos que ya
  carga la ficha (`crm.repository.ts`); la comparativa reutiliza el cálculo de toda la base que ya hace el listado.
- Web: maquetada con las piezas compartidas del rediseño (`21a` §6, `components/dashboard/primitives/`):
  `EntityHeader` para la cabecera, `TabNav` para las pestañas (enlaces `?tab=resumen|analisis|historial|notas`, así
  cada pestaña se puede compartir y recargar), `StatRow`/`StatTile` para las cifras y `Section` para cada bloque.
  Solo tokens (`bg-card`, `text-ink`, `text-ink-muted`, `border-border`, `.mood-heading`, `.mood-figure`); colores y
  fuentes los decide el Mood. Los gráficos de Finanzas pasan a `components/dashboard/charts/` y Finanzas los importa
  desde ahí (sin cambiar su aspecto).
- Se entrega en un PR contra `main` con `npm run verify` en verde.

## 4. Fuera de esta propuesta

- **Puntualidad:** requiere registrar la hora de llegada (un "Ha llegado" en la agenda y una columna nueva, gate
  4.1). Si interesa, va como pieza aparte.
- **Vistas detalladas de recursos y equipo:** parte de la misma petición de Juan, pero es otra pantalla; se
  propondrá por separado para no mezclarlo con la ficha de cliente.

## 5. Decisiones que necesito de Juan

1. **Organización en 4 pestañas** (Resumen, Análisis, Historial, Notas y privacidad). Recomendación: sí; una sola
   página larga con todo esto sería difícil de leer.
2. **Valor estimado a 12 meses**, marcado como estimación y solo con 3+ visitas. Recomendación: sí.
3. **Puntualidad fuera por ahora** (no hay dato). Recomendación: sí; se propone aparte si la quieres.
4. **Comparativa con el resto de clientes** ("gasta más que el X %"). Recomendación: sí.

## 6. Implementación

Juan respondió "Si" a las 4 decisiones (2026-10-02). Detalle técnico en `docs/architecture.md`, sección "Ficha de
cliente con análisis".

- API: `validation/crm-insights.rules.ts` (20 tests) y `insights` en `GET /api/crm/users/:id`. Umbrales:
  estimación con 3+ visitas, comparativa con 5+ clientes, preferencias con 3+ reservas en 365 días.
- Web: 4 pestañas por `?tab=`, piezas compartidas de 21a §6 en `components/dashboard/primitives/` y gráficos de
  Finanzas en `components/dashboard/charts/`.
- Verificado en local (base de pruebas, cliente con 13 reservas en 12 meses): las 4 pestañas en escritorio (1440 px)
  y móvil (390 px) sin desplazamiento horizontal, filtro del historial, cliente sin visitas (estados vacíos) y
  Finanzas con el mismo aspecto tras mover los gráficos.
- Aproximaciones declaradas: aviso al cancelar con `updatedAt`; el percentil cuenta solo clientes con visitas.
