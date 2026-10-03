# Hito 24c — Web del negocio, Fase 1b (funcionalidad)

Cierra la Fase 1 del plan «Web del negocio: plan de diseño y funcionalidades» (2026-10-03). Sin migraciones,
dependencias ni cambios de autenticación. Dos rutas públicas nuevas, aprobadas por Juan («Adelante», 2026-10-03):
`/{slug}/imagen-compartir` y `/{slug}/sitemap.xml`. Ninguna expone datos que el DTO público no diera ya.

## Qué cambia

| Punto del plan | Qué hace | Dónde |
|---|---|---|
| D7 Barra de aviso | Una línea encima del menú en todas las páginas del negocio, con fecha de fin opcional. Se muestra hasta el final de ese día en la zona horaria del negocio. | `LandingConfig.announcement`, `lib/landing-extras.ts#activeAnnouncement`, `landing-chrome.tsx#AnnouncementBar` |
| F5 Botones de cabecera | El negocio elige qué hace el botón principal (reservar, WhatsApp o llamar) y el segundo (ver servicios, reservar, WhatsApp, llamar o ninguno). El API exige el número que abre cada botón y que sean distintos; al leer, un botón sin número cae a «Reservar» o desaparece. | `LandingConfig.heroActions`, `resolveHeroActions`, `landing-page.tsx#HeroCtas` |
| F3 Páginas propias | Hasta 3 páginas en `/{slug}/p/{dirección}`, enlazadas en el pie y, si se marca, en el menú. Texto plano: línea en blanco = párrafo, `## ` = subtítulo, `- ` = lista. Nada se interpreta como HTML. | `LandingConfig.pages`, `parsePageBody`, `app/(public)/[slug]/p/[pagina]/page.tsx`, `landing-detail.tsx#OwnPageDetail` |
| F4 Galería ampliable | Cada foto se abre a pantalla completa en un `<dialog>` nativo: foco atrapado, Escape, devolución del foco, flechas y botones anterior/siguiente. Sin librería. | `components/public/landing/gallery-grid.tsx` |
| S1 Imagen al compartir | PNG 1200×630 con el color de marca (con contraste corregido), el nombre, el titular y la dirección. Se usa cuando no hay foto propia (antes caía al logo). No descarga ninguna imagen remota. | `app/(public)/[slug]/imagen-compartir/route.tsx`, `shareImageContent` |
| S4 Sitemap por negocio | Portada, reserva, páginas propias, servicios y, si esas secciones se muestran, equipo y productos. `404` sin `PORTAL_BASE_URL` (un sitemap necesita URL absolutas). | `app/(public)/[slug]/sitemap.xml/route.ts`, `sitemapPaths`, `buildSitemapXml` |

## Decisiones

- **Compatibilidad:** los tres campos nuevos llevan `.default(...)`: una landing guardada antes sigue igual (sin
  aviso, «Reservar» + «Ver servicios», sin páginas).
- **Menú con muchas entradas:** con más de 5 enlaces el menú aparece desde 1024 px y con más de 6 desde 1280 px; por
  debajo queda el botón de reservar, como en móvil. Nunca desborda: si los títulos son largos, salta de línea.
- **Sitemap y robots:** no hay `robots.txt` de plataforma. El negocio da de alta su `/{slug}/sitemap.xml` en Google
  Search Console cuando tenga dominio y producción.
- **Etiquetas de los botones:** el de WhatsApp usa el texto visible como nombre accesible; el de llamar,
  «Llamar a {negocio}».

## Verificación

`npm run verify` en verde. En navegador (Chromium/Playwright, API y Postgres locales): guardar aviso, botones y
página desde el editor; aviso visible hasta el día de fin y oculto al día siguiente; botón principal a `wa.me` en
pestaña nueva; página propia con subtítulo y lista, un `<script>` escrito en el texto se muestra como texto; `404`
en una página inexistente; galería abierta con teclado, flechas en bucle, Escape devuelve el foco a la foto; imagen
`200 image/png`; sitemap `200 application/xml` con las URL esperadas y `404` para un negocio inexistente; `og:image`
de una ficha cae a la imagen generada sin portada; sin desbordamiento horizontal a 375, 800, 1024 y 1280 px con tres
páginas en el menú.
