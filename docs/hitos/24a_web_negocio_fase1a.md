# Hito 24a — Web del negocio, Fase 1a

Primer bloque del plan «Web del negocio: plan de diseño y funcionalidades» (2026-10-03). Objetivo: que la web
pública de cada negocio deje de leerse como una plantilla. Sin migraciones, dependencias, endpoints nuevos ni
cambios de autenticación: todo vive en `Tenant.configJson.landing` y en la web.

## Qué cambia

| Punto del plan | Qué hace | Dónde |
|---|---|---|
| D4 Textos propios | Título propio por sección y texto del botón principal. Vacío = el texto de siempre. La navegación usa el mismo título. | `LandingConfig.wording`, `lib/landing-wording.ts`, tarjeta «Textos de la página» del editor |
| D1 Favicon propio | El logo del negocio, o su inicial sobre su color de marca (SVG en línea, sin ruta ni petición a ninguna URL del negocio). | `lib/tenant-icon.ts`, `app/(public)/[slug]/layout.tsx` |
| D8 Pie completo | Nombre y dirección, contacto (teléfono, WhatsApp, email), redes y enlaces a privacidad y aviso legal. Cada bloque solo sale con datos. | `landing-chrome.tsx#LandingFooter` |
| F1 Aviso legal | `/{slug}/aviso-legal` (LSSI art. 10) con los «Datos legales» de Ajustes o, si faltan, el contacto de la landing. `noindex`. | `lib/legal-notice.ts`, `app/(public)/[slug]/aviso-legal/page.tsx` |
| F2 WhatsApp | `contact.whatsapp` (formato internacional obligatorio, validado en el API) abre `wa.me` desde la franja de datos, Contacto, el pie y la barra móvil. Nunca es `Tenant.whatsappNumber` (el número del bot). | `landing.schema.ts`, `lib/landing.ts#whatsappHref` |
| S1-S3 Buscadores | Imagen al compartir con respaldo (foto propia, portada, galería, logo), URL canónica y JSON-LD de `Service`/`Product`/`Person` con `BreadcrumbList` en las fichas. | `lib/landing.ts#buildDetailJsonLd`, `lib/site-url.ts`, páginas de ficha |

## Decisiones

- **Compatibilidad:** `wording` y `contact.whatsapp` llevan `.default(...)` en el esquema zod: una landing guardada
  antes de este hito sigue publicada y sin cambios visibles.
- **Origen público:** canónicas, `metadataBase` y migas usan `PORTAL_BASE_URL` (la misma variable que ya usa el API
  para los enlaces de sus emails). Sin ella, esas URL se omiten en vez de publicar un host equivocado.
- **Favicon de la plataforma:** pasa de `app/favicon.ico` (Next lo añade a TODAS las páginas) a `public/favicon.ico`
  declarado en `app/layout.tsx#metadata.icons`, para que el layout público lo sustituya. Verificado: `/{slug}` solo
  lleva el icono del negocio y `/login` solo el de la plataforma.
- **Imagen generada al compartir y sitemap:** quedan para la Fase 1b. Ambas son rutas públicas nuevas (aunque solo
  muestren datos ya públicos) y el plan pide confirmarlas antes.
- **Botones por servicio:** siguen diciendo «Reservar»; el texto propio cambia los botones generales de la página.

## Verificación

- `npm run typecheck`, `lint:server`, `lint:client`, `npm test` y `build:client` en verde.
- Navegador real (Chromium/Playwright, `next dev` + API + Postgres 16 local desechable, tenant de prueba
  `estudio-lumbre`): guardar un WhatsApp sin prefijo da `400` con la etiqueta del campo; con prefijo se publica.
  Navegación, títulos y los 4 botones generales usan los textos propios; 4 enlaces `wa.me` correctos; pie completo
  en Contemporáneo y centrado en Editorial; aviso legal con titular, NIF, domicilio, email y teléfono; JSON-LD
  `Service` + `BreadcrumbList` y canónica en la ficha de servicio; sin scroll horizontal a 375 y 1280 px.
- **No verificado:** Safari/Firefox, lector de pantalla, móvil real; cómo pinta cada navegador un logo no cuadrado
  como favicon. Los textos nuevos y el aviso legal no tienen firma de Marketing ni revisión legal.
