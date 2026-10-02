# Hito 20d — Landing page por negocio (propuesta para validar)

Estado: **validada por Juan (2026-10-01: ruta `/{slug}`, imágenes por URL, gate 4.4 "Aprobado") e implementada**. Ver §12.
Línea de trabajo 4 de la decisión del 2026-10-01 (producción aplazada).
Dueño de Moods y de los componentes del flujo de reserva: hilo "Rediseño visual con Moods".
Esta línea define el **contenido** de la landing y su **enlace** con el flujo; la composición
visual por Mood la aporta ese hilo.

## 1. Objetivo

Que cada `Tenant` tenga una página pública propia (lo que hoy un negocio pequeño resuelve con
Instagram o una web de plantilla) cuyo único fin es llevar al cliente a reservar. Cada servicio
de la landing abre el flujo de reserva **ya en el paso 2** con ese servicio elegido.

## 2. Rutas

| URL | Hoy | Propuesta |
|---|---|---|
| `/{slug}` | Flujo de reserva | **Landing** (Server Component, indexable) si `landing.enabled`; si no, el flujo como hoy |
| `/{slug}/reservar` | — | Flujo de reserva (mismo `page.tsx` actual, movido) |
| `/{slug}/reservar?servicio={serviceId}` | — | Flujo con el servicio preseleccionado, entra en paso 2 |

- Un negocio sin landing activada no nota ningún cambio: `/{slug}` sigue mostrando el flujo.
- Los dos enlaces de recuperación de los emails (`notification.service.ts:343-358`) pasan a
  `/{slug}/reservar?utm_...`: quien viene de una cancelación quiere reservar otra hora, no ver
  la landing.
- `reservar` es un subsegmento bajo `[slug]`, no colisiona con `RESERVED_TENANT_SLUGS`.
- `proxy.ts`: sin cambios (el allowlist del dashboard no incluye `/{slug}/*`).
- `?servicio` con un id inexistente o inactivo se ignora en silencio: el flujo arranca en paso 1.

## 3. Secciones de la landing (v1)

Orden fijo por defecto; el negocio puede **ocultar** y **reordenar** las marcadas como opcionales.
Todo texto es plano (sin HTML ni Markdown) y se pinta como texto React: cero riesgo de XSS.

| # | Sección | Fuente de datos | Opcional | CTA |
|---|---|---|---|---|
| 1 | **Cabecera** (hero): nombre, logo, portada, titular, subtítulo, estado "Abierto ahora / Abre a las 10:00" | `Tenant` (ya público) + `landing.hero` | No | "Reservar" → `/reservar` |
| 2 | **Servicios**: nombre, duración, precio | `GET /api/public/tenants/:slug/services` (ya existe) | No | "Reservar" en cada tarjeta → `/reservar?servicio=id` |
| 3 | **Sobre nosotros**: texto + 1 imagen | `landing.about` | Sí | — |
| 4 | **Equipo**: nombres de `Resource` activos | `GET .../resources` (ya existe) | Sí | — |
| 5 | **Galería**: hasta 6 imágenes | `landing.gallery` | Sí | — |
| 6 | **Horario** semanal | `Tenant.businessHours` (ya público) | No | — |
| 7 | **Ubicación y contacto**: dirección, enlace "Cómo llegar" (Google Maps por URL, sin iframe), teléfono, email, redes | `landing.contact` | Sí | — |
| 8 | **Preguntas frecuentes**: hasta 8 pares | `landing.faq` | Sí | — |
| 9 | **Pie**: nombre, enlaces legales (cuando existan), "Reservas con Core Reservas" | `Tenant` | No | — |

Barra fija inferior en móvil con "Reservar" (visible tras pasar la cabecera).

Fuera de v1, a propósito:
- **Reseñas/testimonios**: si los escribe el propio negocio son fabricables y engañan al cliente.
  Cuando haya reservas completadas, se pueden pedir reseñas verificadas por email (encaja con CRM).
- **Dominio propio** (`minegocio.com`): necesita despliegue, Caddy con TLS bajo demanda y
  verificación DNS. Depende de producción.
- **Subida de imágenes**: hoy `logoUrl`/`coverImageUrl` son URLs externas. Subir ficheros exige
  almacenamiento (S3/R2) y una dependencia nueva. v1 usa URLs `https://`, igual que el logo.
- **Mapa embebido**: un iframe de Google Maps mete cookies de terceros y obliga a banner de
  consentimiento. v1 usa un enlace externo.

## 4. Datos: dónde se guarda

**Recomendación: `Tenant.configJson.landing`**, igual que ya se hace con `configJson.mood`.

- Sin migración (gate 4.1 no aplica).
- Validado en servidor con un `zod` estricto (`landingConfigSchema`) con límites de longitud:
  titular 80, subtítulo 160, sobre nosotros 1.200, FAQ 8 × (120 + 600), galería 6 URLs,
  URLs solo `https://`, máximo 2048 caracteres cada una.
- Merge sin pisar otras claves, mismo patrón que `mergeMoodIntoConfigJson`.

Forma propuesta (en `packages/types`):

```ts
interface LandingConfig {
  enabled: boolean;
  sections: Array<{ id: LandingSectionId; visible: boolean }>; // orden = orden del array
  hero: { headline: string; subheadline: string | null };
  about: { text: string; imageUrl: string | null } | null;
  gallery: Array<{ url: string; alt: string }>;
  contact: {
    address: string | null;
    mapsUrl: string | null;
    phone: string | null;   // teléfono PÚBLICO del negocio, distinto de whatsappNumber
    email: string | null;
    social: Array<{ network: "instagram" | "facebook" | "tiktok" | "web"; url: string }>;
  };
  faq: Array<{ question: string; answer: string }>;
  seo: { description: string | null };
}
```

Alternativa descartada: modelo `TenantLanding` propio. Solo compensa si hay varias páginas por
negocio, versiones/borradores o búsquedas por campo. Si llega ese caso, se migra desde el JSON.

## 5. API

| Endpoint | Tipo | Gate |
|---|---|---|
| `GET /api/public/tenants/:slug` | **Existente**; el DTO gana `landing: PublicLandingDto \| null` y `mood` | 4.4 (amplía datos públicos) |
| `GET /api/tenants/:id/landing` | Nuevo, autenticado, `TENANT_ADMIN` | No (no es público) |
| `PATCH /api/tenants/:id/landing` | Nuevo, autenticado, `TENANT_ADMIN`, mismo patrón que `/branding` | No (no es público) |

- Ningún endpoint público nuevo. El DTO público expone solo `landing` ya validado, y `null`
  si `enabled: false` (así un borrador no se filtra).
- `mood` en el DTO público lo necesita también el hilo de Moods para que se vea en el portal;
  se hace una sola vez, en el PR que llegue antes.
- `whatsappNumber` sigue sin exponerse. El teléfono de contacto es un campo aparte que el
  negocio decide publicar.

## 6. Edición desde el dashboard

Nueva página `/settings/landing` (ya cubierta por `/settings/:path*` en `proxy.ts`):

- Interruptor "Publicar landing". Apagado = `/{slug}` sigue siendo el flujo.
- Lista de secciones con mostrar/ocultar y subir/bajar (botones, no drag-and-drop: sin
  dependencia nueva y accesible por teclado).
- Formulario por sección con `react-hook-form` + `zod` (ya instalados), contador de caracteres.
- Botón "Ver página" que abre `/{slug}` en otra pestaña. Si la landing está apagada, abre
  `/{slug}?preview=1`, que solo pinta el borrador si hay cookie de operador del mismo tenant
  (la comprobación la hace la API, no el cliente).
- Solo `TENANT_ADMIN`.

## 7. Enlace con el flujo de reserva

Único cambio en el flujo (propiedad del hilo de Moods, acordado con él):
`reservar/page.tsx` lee `searchParams.servicio` y lo pasa como `initialServiceId` al hook
`hooks/useBookingFunnel` (que extrae el hilo de Moods, ver `20a_moods_composicion_propuesta.md`).
Cuando llegan los servicios, si el id existe, el hook preselecciona el servicio → paso 2. Así
funciona igual en los 3 Moods. Si este PR llega antes que el hook, la preselección vive en la
página y el hilo de Moods la mueve al hook. El botón "Cambiar" del recibo sigue
funcionando igual. No se duplica ningún componente del flujo.

## 8. Moods

La landing no define estilos propios: cada sección es un componente en
`components/public/landing/` que consume el registro tipado de piezas por Mood
(`components/moods/`, `Record<Mood, MoodComponents>`) y los tokens de `[data-mood]`, que el hilo
de Moods pone en el contenedor raíz de `app/(public)/[slug]/layout.tsx` (así llega a la landing y
al flujo) (p. ej. Contemporáneo: hero a sangre con servicios en lista densa; Editorial: hero partido
con mucho blanco y servicios en columna; Artesanal: hero con portada recortada asimétrica y
servicios en tarjetas). Las variantes concretas las define el hilo de Moods; aquí se entrega el
contrato de datos de cada sección.

## 9. SEO

- `/{slug}` como Server Component con `generateMetadata`: título, `seo.description`, Open Graph
  con `coverImageUrl`.
- JSON-LD `LocalBusiness` (nombre, dirección, horario, teléfono, `url`, `image`).
- `/{slug}/reservar` con `noindex` (no aporta en buscador y duplica contenido).
- `sitemap.xml` con las landings activas: fase posterior, al desplegar.

## 10. Fases

| Fase | Contenido | Gates |
|---|---|---|
| F1 | `LandingConfig` en `packages/types`, `landingConfigSchema`, GET/PATCH autenticados, DTO público ampliado, tests | 4.4 |
| F2 | Mover flujo a `/{slug}/reservar`, deep link `?servicio`, enlaces de email, landing pública con las 9 secciones | — |
| F3 | Editor `/settings/landing` + vista previa | — |
| F4 | SEO (metadata, JSON-LD, `noindex`), docs (`architecture.md`, `apps/web/CLAUDE.md`) | — |

Sin dependencias nuevas (4.2) ni migraciones (4.1) en ninguna fase.

## 11. Decisiones que necesita Juan

1. **Ruta**: landing en `/{slug}` y flujo en `/{slug}/reservar` (recomendado) o landing en
   `/{slug}/inicio` sin mover el flujo.
2. **Imágenes por URL** en v1 (recomendado) o subida de ficheros ya (añade almacenamiento y
   una dependencia).
3. **Gate 4.4** para ampliar `GET /api/public/tenants/:slug` con `landing` y `mood`.

## 12. Implementación (desviaciones respecto a la propuesta)

- Escritura con `PATCH /api/tenants/:id/landing` (cuerpo completo), mismo verbo que `/branding`.
- Vista previa de borradores **dentro del dashboard** (el componente real de la landing con los datos del borrador)
  en lugar de `/{slug}?preview=1`: así no se toca autenticación en el portal público (gate 4.3).
- El pie no lleva "Reservas con Core Reservas": los tests de copy prohíben el nombre de la plataforma (marca blanca).
- "Abierto ahora" en la cabecera se sustituyó por marcar "Hoy" en la tabla de horario (calculado en la zona del negocio).
- Un único layout para los 3 Moods de momento; las variantes de composición las conecta el hilo de Moods.
