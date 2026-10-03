# Hito 25c — Subir imágenes desde el panel (F8)

Gate 4.3 (validación de archivos subidos) aprobado por Juan el 2026-10-03 («Aprobado»). Sin dependencias nuevas (ni
`multer` ni `@supabase/supabase-js`: cuerpo binario con `express.raw` y API REST de Supabase Storage con `fetch`), sin
migración y sin endpoints públicos.

## Qué hace

Junto a cada campo de imagen hay un botón «Subir imagen»:
- Ajustes: logo y portada.
- Página web: imagen de «Sobre nosotros», foto de cada persona del equipo y galería.
- Fichas de servicio y de producto.

La imagen se sube y su dirección pública rellena el mismo campo; hay que guardar como siempre. Pegar una dirección sigue
funcionando.

## API

`POST /api/uploads/images` (`routes/upload.routes.ts`): `authenticate` → `authorize("TENANT_ADMIN")` →
`uploadRateLimit` (por negocio: 30/10 min, 200/24 h) → `rawImageBody` → controlador. El cuerpo se lee solo después de
comprobar sesión, rol y límite.

- Cuerpo: los bytes de la imagen con `Content-Type` `image/jpeg`, `image/png` o `image/webp`; máx. 5 MB (`413
  IMAGE_TOO_LARGE`; el parser deja de leer al pasarse).
- Tipo decidido por los primeros bytes (`validation/image-upload.rules.ts#detectImageType`), nunca por el nombre ni la
  cabecera: un SVG, HTML o PDF renombrado da `400 INVALID_IMAGE`. SVG excluido a propósito (puede llevar scripts).
- Ruta en el bucket: `{tenantId de la sesión}/{uuid}.{ext}`. Nada de lo que manda el cliente entra en la ruta; nunca
  sobrescribe (`x-upsert: false`).
- Respuesta `201 { url }` con la URL pública. Sin configuración: `503 UPLOADS_NOT_CONFIGURED` (el panel pide pegar la
  dirección). Fallo de Storage: `502 STORAGE_UNAVAILABLE`.
- Logs: solo `tenantId`, tamaño, tipo y el código HTTP de Storage. Nunca la clave.

## Configuración

- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (clave service_role, solo en `apps/api`), `SUPABASE_STORAGE_BUCKET`
  (por defecto `landing`). `config/storage-config.ts` falla al arrancar si solo hay una de las dos o la URL no es https
  en producción.
- Bucket `landing` creado en el proyecto Supabase `core-reservas` el 2026-10-03: público (lectura por URL), límite de
  5 MB y solo JPEG/PNG/WebP también a nivel de bucket. Sin políticas de escritura para `anon`/`authenticated`: solo la
  clave de servicio de la API puede subir. Plan gratuito: 1 GB de almacenamiento.
- Pendiente para el despliegue: poner `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en el entorno de la API.

## Verificación

- Tests: reglas de bytes (JPEG/PNG/WebP sí; SVG, GIF, PDF, WAV, HTML no), configuración (sin fugas de la clave),
  servicio contra un Storage simulado en local (ruta, cabeceras, 502), parser binario (413, tipos no admitidos) y límite
  por negocio.
- API real con Storage simulado: PNG → `201`; SVG renombrado a `.png` → `400 INVALID_IMAGE`; sin sesión → `401`; 6 MB →
  `413`; 3,3 MB a través del rewrite de Next → `201`.
- Navegador: subida de portada en Ajustes (vista previa y aviso «Imagen subida. Guarda los cambios para usarla.»), GIF
  rechazado en el navegador, subida en la galería del editor.
