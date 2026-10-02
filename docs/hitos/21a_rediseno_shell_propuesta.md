# Hito 21a — Rediseño del shell, tokens y Moods (segunda ronda): propuesta

Estado: APROBADA por Juan el 2026-10-02 ("Aprobado"; contador opción A; imágenes por enlace, subida de fotos más adelante). Implementación: `21a_rediseno_shell_implementacion.md`.
Maquetas: artefacto "Shell y Moods v2" (enlace en el hilo del proyecto).
Base: `main` en 774e9a1 (CRM Fase 2A). Sustituye parcialmente a `20a` (composición por Mood) y a `16a` §4.2 (ver §5).

## 1. Qué pidió Juan

1. Quitar el logo de la barra lateral; en su lugar, una portada (banner) en la primera pantalla con el logo u otra solución.
2. Quitar ruido de la barra lateral.
3. Hacer más elegante el indicador de reservas pendientes encima de "Panel".
4. Arreglar la imagen de la página de reservas: una o varias imágenes en lugar del logo.
5. Cambiar por completo tipografías, diseño general y el azul por defecto (Artesanal y la vista estándar).

Fuera de este hilo: ficha de cliente (hilo CRM) y vistas de recursos y plantilla (hilo propio). Ambos construyen sobre las piezas compartidas de §6.

## 2. Diagnóstico (código actual)

- Barra lateral (`components/dashboard/sidebar.tsx`): logo en caja blanca de 40px, títulos de grupo en mayúsculas, un `•` delante de cada elemento, y abajo tres bloques apilados (enlace al portal, "Rol: …", cerrar sesión). Son 6 tipos de elemento visual para 8 enlaces.
- Indicador de pendientes (`SidebarPendingBadge`): círculo ámbar relleno de 24px con el número. Es el elemento más saturado de la pantalla aunque solo sea un contador.
- El "azul": la paleta neutra de `globals.css :root` tiene matiz 260 (gris azulado) en fondo, bordes, texto y barra lateral. En Artesanal, además, la variante `block` rellena toda la barra con el color de marca, así que un Tenant con color azul ve la barra entera azul.
- Portal (`components/public/portal-cover-panel.tsx`): sin `coverImageUrl` el panel lateral amplía el logo sobre un tinte de marca; el panel no ocupa la altura de la página (termina hacia 779px en 1600×1000). Solo admite una imagen (`Tenant.coverImageUrl`).
- Tipografías: Geist en todo; Fraunces en titulares de Editorial; Space Mono Bold en titulares de Artesanal.

## 3. Propuesta

### 3.1 Portada del Panel (sustituye al logo en la barra)
Banda de 168px (132px en móvil) solo en `/` (Panel):
- Fondo: primera imagen del negocio (`coverImageUrl` o galería) con velo de lectura; sin imagen, un patrón generado por Mood en el color de marca al 10-14%.
- Izquierda: logo en un recuadro de 48px (si existe; si no, monograma con iniciales), nombre del negocio, fecha y "N reservas hoy".
- Derecha: "Ver tu página" (sale de la barra lateral) y, si hay pendientes, una acción "3 por confirmar" que lleva a la más antigua.
Componente nuevo `PanelCover` en `components/dashboard/panel-cover.tsx`, variantes de patrón en el registro de Moods.

### 3.2 Barra lateral sin ruido
- Arriba: nombre del negocio en texto (14px, seminegrita) y el botón de plegar. Sin logo.
- Enlaces con icono de trazo de 16px en lugar de `•`. Grupos separados por espacio, sin títulos en mayúsculas.
- Abajo: una sola fila de cuenta (iniciales + rol) que abre un menú con "Ver tu página" y "Cerrar sesión".
- Artesanal: la barra deja de rellenarse con el color de marca; pasa a un bloque de tinta del Mood (verde oscuro). La marca queda solo en el elemento activo.

### 3.3 Indicador de pendientes
Recomendado (opción A): número en cifras tabulares, alineado a la derecha del enlace, en tinta secundaria, precedido de un punto ámbar de 6px. Sigue siendo un enlace a la reserva más antigua con área táctil de 24px y nombre accesible "N reservas pendientes de confirmar".
Alternativas en las maquetas: B (solo punto en el icono, número en la portada) y C (cápsula con borde ámbar).

### 3.4 Imágenes del portal de reservas
- Arreglo: el panel de imagen pasa a `sticky top-0 h-dvh` y cubre toda la altura.
- Fuente de imágenes: la galería que ya existe en la configuración de la landing (`gallery: [{url, alt}]`, solo https, `apps/api/src/schemas/landing.schema.ts`) más `coverImageUrl`. Con 1 imagen, imagen completa; con 2-3, mosaico (una grande y dos pequeñas); el logo nunca se amplía.
- Sin imágenes: el patrón del Mood con el nombre del negocio en tipografía grande.
- Móvil: una franja de imagen de 160px encima del embudo.
- Sin migración ni endpoint nuevo: se edita en Ajustes > Página web con el PATCH actual.

### 3.5 Tipografía y color por Mood
El Mood pasa a definir también la paleta neutra (fondo, superficies, texto, bordes, barra). El color de marca sigue saliendo de `getAccessibleBrandColors` y solo tiñe acentos: enlace activo, botón principal, patrón de la portada.

| Mood | Titulares | Texto y datos | Paleta neutra |
| --- | --- | --- | --- |
| Contemporáneo (vista estándar) | Instrument Sans 600 | Instrument Sans 400/500, cifras tabulares | Grafito sin matiz azul (croma ≈ 0.003, matiz 90) |
| Editorial | Newsreader 500 (óptico) | Instrument Sans | Papel gris verdoso, tinta casi negra |
| Artesanal | Bricolage Grotesque 700 | Bricolage Grotesque 400 | Salvia clara, barra en tinta verde oscura |

Las fuentes se autoalojan con `next/font/local` (archivos woff2 en `app/fonts/`, licencia OFL), igual que hoy Fraunces y Space Mono. No es una dependencia de `package.json`, así que no activa la puerta 4.2. Se retiran Geist (como fuente de la app), Fraunces y Space Mono.

## 4. Puertas de aprobación

Lo recomendado (§3) no toca ninguna: sin migración, sin dependencias, sin endpoints, sin autenticación.
Si Juan prefiere subir imágenes desde el panel (Supabase Storage) en lugar de pegar enlaces:
- [Acción propuesta] Añadir `@supabase/supabase-js` y un endpoint autenticado `POST /api/tenants/me/images` que sube a un bucket público de solo lectura.
- [Archivos afectados] `apps/api/package.json`, `apps/api/src/routes/*`, nuevo servicio y repositorio de imágenes, `apps/web` Ajustes > Página web.
- [Riesgo potencial] Puertas 4.2 y 4.4; subida de ficheros (tamaño, tipo MIME, contenido malicioso); coste y cuota del plan gratuito de Supabase (1 GB).
Recomendación: enlaces ahora, subida cuando haya clientes reales.

## 5. Decisiones que cambian

- `16a` §4.2 ("el color queda fuera de la capa de Mood"): pasa a "el color de MARCA queda fuera; la paleta NEUTRA es del Mood".
- `20a`: Artesanal deja la barra rellena con el color de marca.

## 6. Piezas compartidas (para los hilos de CRM y de recursos y plantilla)

Contratos en `apps/web/types/ui-primitives.ts`, componentes en `apps/web/components/dashboard/primitives/`. Solo leen tokens; ningún color fijo.

- `PageHeader({ title, description?, actions? })`: título de página con `.mood-heading`.
- `EntityHeader({ name, initials, meta: string[], status?, actions? })`: cabecera de ficha (cliente, recurso, miembro de la plantilla). Sin foto: monograma con iniciales.
- `StatTile({ label, value, delta?, hint? })` y `StatRow` (fila de 2-4 cifras con divisores).
- `Section({ title, action?, children })`: bloque con título y separador, sin tarjeta por defecto.
- `TabNav({ items: { href, label, count? }[] })`: pestañas de ficha con enlaces (Resumen, Reservas, Notas…).

Hasta que estén en `main`, los otros hilos pueden maquetar con estos nombres y props.
