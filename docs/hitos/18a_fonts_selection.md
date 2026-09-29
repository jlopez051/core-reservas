# Hito 18a — Selección real de tipografías por Mood

Proyecto: Core Reservas (SaaS multi-inquilino, marca blanca)
Fase: Hito 18 (Diseño) — **investigación de tipografías, cero código tocado, cero fuente descargada**
(tarea de solo lectura; no se ha modificado ni un archivo de `apps/` ni `prisma/`)
Estado: Recomendación cerrada — Developers ejecuta a partir de este documento (Fase 2 de `16c` §1.3/§5,
Fase 2 "Añadir Editorial y Artesanal como capas de tokens + estrategia de tipografía")
Autor: VP de Diseño, Task Force Core Reservas
Fuentes leídas directamente (no de memoria): `docs/hitos/16a_design_blueprint.md` (íntegro, tabla de
Moods §4.1), `docs/hitos/16c_dev_technical_feasibility.md` (íntegro, §1.3 restricción de
`next/font/google` y estrategia de autohospedado con `next/font/local`), `apps/web/lib/contrast.ts`
(íntegro), `apps/web/app/layout.tsx`, `apps/web/app/globals.css` (bloque `[data-mood="..."]` real, Hito
17a, ya en producción), `apps/web/CLAUDE.md` (sección "Motor de Moods + Bento Box").

Mandato del founder: Fase 1 (Hito 17a, en producción) usó `Geist Sans`/`Geist Mono` — la tipografía ya
instalada — como aproximación deliberada del carácter de los 3 Moods, precisamente porque el founder pidió
no fijar fuentes concretas hasta ahora. Esta fase elige las 3 tipografías reales, dentro de la restricción
técnica ya decidida en `16c`: autohospedado vía `next/font/local` (incluido en Next.js, cero dependencia
nueva), nunca `next/font/google` (no admite carga dinámica por tenant).

---

## 0. Resumen ejecutivo

**No recomiendo sustituir las 3 familias.** La tabla de `16a` §4.1 describe el carácter de Contemporáneo
como *"la evolución directa del carácter que `10a` ya construyó (Geist + Geist Mono para datos)"* — es
decir, el propio Blueprint ya afirma que Geist **es** el carácter de Contemporáneo, no una aproximación
a sustituir. Cambiarlo ahora por una fuente nueva sería noveldad sin justificación textual, exactamente lo
que el mandato del founder pide evitar ("sin fijar fuentes concretas... hasta este momento" no significa
"cambia todo lo que ya funciona"). Recomiendo:

| Mood | Tipografía real (titulares + datos) | Cuerpo de texto | Fuente nueva a autohospedar |
|---|---|---|---|
| **Contemporáneo** | **Geist Sans** (titulares) + **Geist Mono** (cifras/datos) | Geist Sans | Ninguna — ya instalada, ya licenciada, ya usada en `--font-mood-heading` desde Hito 17a |
| **Editorial** | **Fraunces** (solo titulares) | Geist Sans (sin cambio) | **Fraunces**, 1 archivo variable |
| **Artesanal** | **Space Mono** (titulares Y datos) | Geist Sans (sin cambio) | **Space Mono**, 1 archivo estático (Bold) |

Resultado: **2 familias nuevas, 2 archivos `.woff2` nuevos** en total (no 3×N como `16c` §1.3 temía) —
Geist Sans/Mono siguen siendo la base de cuerpo de texto en los 3 Moods, así que ni siquiera se duplican
como "familia de respaldo": es la MISMA carga que ya existe hoy, sin cambio.

---

## 1. Justificación por Mood, contra la tabla exacta de `16a` §4.1

### 1.1 Contemporáneo — se mantiene Geist Sans / Geist Mono

Texto exacto de `16a` §4.1, columna "Carácter tipográfico": *"Sans geométrica de trazo uniforme para
todo (titulares y cuerpo comparten familia, se distinguen por peso), cifras tabulares SIEMPRE para datos
(horas, precios, KPIs)"*. Y columna "Personalidad": *"Preciso, confiado, ligeramente frío... Es la
evolución directa del carácter que `10a` ya construyó (Geist + Geist Mono para datos)"*.

Geist (Vercel, 2023) fue diseñada explícitamente como una sans "geométrica, funcional, para interfaces",
con cifras tabulares nativas — es decir, cumple la descripción de la tabla palabra por palabra, no por
aproximación. Sustituirla por otra sans geométrica (evalué `Space Grotesk` como alternativa: también
OFL, también variable, con un carácter más "técnico/monoespaciado" que se acerca más a Artesanal que a
la frialdad fintech de Contemporáneo) habría sido cambio por cambio, no una mejora defendible contra la
tabla. **Mantener Geist es la elección real, no la ausencia de elección.**

### 1.2 Editorial — Fraunces (titulares), Geist Sans se mantiene para cuerpo y datos

Texto exacto: *"Serif editorial de trazo con contraste (fino/grueso) para titulares, sans neutra para
cuerpo y datos — la mezcla en sí es la idea distintiva, no una familia concreta"*. Personalidad:
*"Cálido, pausado, con autoridad — la sensación de una revista bien maquetada o una clínica boutique"*.

`Fraunces` (Google Fonts, diseñada por Untitled Type para Google Design) es una serif de titulares con
alto contraste de trazo, diseñada explícitamente con un carácter "cálido" (su propio eje variable `SOFT`
existe para ajustar esa calidez) — encaja con "cálida, pausada, con autoridad" mejor que las alternativas
más frías/editoriales-de-revista-de-moda que evalué (`Playfair Display`: alto contraste pero un carácter
más "elegante-frío" de moda, y solo pesos estáticos, no variable; `Source Serif 4`: seria y con autoridad
pero sin la calidez que pide la tabla). El cuerpo y los datos se quedan en Geist Sans — la tabla lo pide
explícitamente ("sans neutra para cuerpo y datos", no una segunda familia nueva), así que no hay una
segunda fuente que descargar para este Mood.

### 1.3 Artesanal — Space Mono (titulares y datos), Geist Sans se mantiene para cuerpo

Texto exacto: *"Mono o slab de carácter marcado para titulares y datos por igual (la propia
'imperfección' tipográfica es la voz de marca), cuerpo en sans legible sin pretensión"*. Personalidad:
*"Humano, cálido, con textura... Es el Mood que hoy NO existe en ninguna de las 3 direcciones de `10a`"*.

`Space Mono` (Google Fonts, Colophon Foundry, comisionada por Google Design) se describe en su propia
ficha de diseño como una monoespaciada deliberadamente "quirky" (con personalidad, no neutra-técnica) —
es literalmente la descripción de "imperfección tipográfica como voz de marca" de la tabla, y no la
alternativa más fría/técnica que evalué (`JetBrains Mono`: variable, muy legible, pero su carácter es
"preciso y técnico", que se acerca más a Contemporáneo que a Artesanal). Al ser una monoespaciada real, el
ancho de carácter fijo garantiza alineación tabular perfecta en KPIs/datos sin depender de que la fuente
soporte la característica OpenType `tnum` — ventaja técnica real para "datos por igual". El cuerpo se
queda en Geist Sans ("sans legible sin pretensión" ya es exactamente lo que Geist Sans es en cuerpo de
texto normal, sin necesidad de una tercera familia).

---

## 2. Fuente de descarga y licencia exacta

| Tipografía | Origen exacto | Licencia | ¿Permite autohospedaje comercial sin atribución visible? |
|---|---|---|---|
| **Geist Sans / Geist Mono** | Ya instaladas hoy vía `next/font/google` (`app/layout.tsx:2`). Para autohospedado local: `fonts.google.com/specimen/Geist` y `.../Geist+Mono`, o el repo canónico `github.com/vercel/geist-font` (releases con `.woff2` estático y variable) | **SIL Open Font License 1.1** (OFL) | Sí. OFL permite uso, modificación y redistribución comercial sin royalty; el único requisito es conservar el aviso de copyright/licencia junto a los archivos de fuente (p. ej. un `OFL.txt` en `public/fonts/`), **nunca** un requisito de atribución visible en la interfaz |
| **Fraunces** | `fonts.google.com/specimen/Fraunces` (diseñada por Untitled Type para Google Fonts) | **SIL Open Font License 1.1** (OFL) | Sí, misma regla que arriba |
| **Space Mono** | `fonts.google.com/specimen/Space+Mono` (Colophon Foundry / Google Design) | **SIL Open Font License 1.1** (OFL) | Sí, misma regla que arriba |

Las tres están en Google Fonts, cuya política exige que todo lo listado ahí sea OFL, Apache 2.0 o Ubuntu
Font License — nunca una licencia propietaria — así que descargar el `.woff2` directamente desde Google
Fonts (o desde `github.com/google/fonts`, el mismo repo que alimenta el catálogo) y servirlo desde
`public/fonts/` vía `next/font/local` es exactamente la vía de autohospedado que `16c` §1.3 ya decidió, y
las tres cumplen sin excepción el criterio de licencia que pide esta tarea.

---

## 3. Variantes/pesos necesarios — minimizando el peso descargado

| Mood | Familia | ¿Variable? | Archivos `.woff2` recomendados | Itálica |
|---|---|---|---|---|
| Contemporáneo | Geist Sans + Geist Mono | Sí, ambas (eje `wght` 100-900 cada una) | **0 nuevos** — ya se descargan hoy, 2 archivos variables (1 sans + 1 mono), sin cambio | No — Geist no incluye itálica por diseño (fuente de interfaz); la tabla de `16a` tampoco la pide para este Mood |
| Editorial | Fraunces | Sí (ejes `wght` 100-900, `opsz` 9-144, `SOFT` 0-100, `WONK` 0-1, todo en 1 archivo roman) | **1 nuevo** (Fraunces Roman Variable) | **Diferida, no incluida en v1.** `16a` no pide itálica explícitamente para titulares; si una futura pieza editorial (cita, subtítulo del recibo) la necesita, es el MISMO archivo variable de Fraunces Italic — decisión aparte, no bloqueante |
| Artesanal | Space Mono | **No** — solo 4 estilos estáticos (Regular 400, Bold 700, Italic, Bold Italic), sin eje variable | **1 nuevo** (Space Mono Bold, 700 — el único peso que usan titulares/datos según el token actual) | No — la tabla no pide itálica para Artesanal ("carácter marcado", no cursiva) |

**Total del sistema: 2 archivos `.woff2` nuevos** (Fraunces Roman Variable + Space Mono Bold estático).
Geist Sans/Mono siguen siendo 2 archivos ya en producción, sin cambio. Recomiendo además subsetting
`latin` únicamente en los 2 archivos nuevos (mismo criterio que `16c` §1.3 ya pedía para acotar peso), y
que Developers verifiquen con `next build` real el peso final antes de aprobar, como la disciplina ya
establecida del equipo exige.

---

## 4. Riesgos explícitos, sin ocultar

1. **Space Mono no es variable y no tiene el peso 600.** El bloque `[data-mood="artesanal"]` YA EN
   PRODUCCIÓN (`app/globals.css:349-352`) fija hoy `--font-mood-heading-weight: 600` (usando
   `--font-geist-mono` como aproximación de Fase 1). Space Mono solo existe en 400 (Regular) y 700
   (Bold) — **no hay un 600 real**. Al cablear esta recomendación, Developers deben cambiar ese token a
   `700` (Bold, el peso que de hecho se recomienda descargar) — usar 600 forzaría al navegador a
   "negrita sintética" (faux-bold) sobre un archivo que no la tiene, una degradación visual real que el
   propio "carácter marcado" del Mood podría camuflar pero que no es una decisión deliberada, es un
   descuido. Esto es un cambio de una línea de token, no de arquitectura, pero debe hacerse a propósito.
2. **Solo 2 pesos disponibles en Space Mono, sin escala de gris intermedia.** Si en el futuro Artesanal
   necesita un peso "regular pero con presencia" para datos secundarios (a diferencia de KPIs/titulares
   en Bold), la única opción sin migrar de familia es añadir un TERCER archivo estático (Regular 400) —
   coste real, no gratis, a diferencia de Fraunces/Geist donde un peso intermedio ya está en el mismo
   archivo variable.
3. **Fraunces es una familia con ejes generosos (`wght`+`opsz`+`SOFT`+`WONK`) — el archivo variable pesa
   más que una serif estática de un solo peso.** Es el trade-off correcto para minimizar EL NÚMERO de
   archivos (1 en vez de 4-6 estáticos si se necesitaran varios pesos), pero el peso en KB de ESE único
   archivo es mayor que el de una fuente estática equivalente; debe medirse con `next build` antes de
   aprobar, no asumirse gratis solo por ser "1 archivo".
4. **La asimetría de "Artesanal" (esquina `--radius-corner-accent`) y el carácter tipográfico son ejes
   independientes** — elegir Space Mono no resuelve ni sustituye el trabajo de esquina asimétrica que
   `16c` §4.3 ya señaló como el más caro de construir; siguen siendo dos piezas de trabajo separadas.

---

## 5. Confirmación de contraste (lectura, sin implementar) contra `getAccessibleBrandColors`

`lib/contrast.ts#getAccessibleBrandColors` (líneas 199-240) es **ciego a tipografía**: opera únicamente
sobre valores hexadecimales (`brandPrimary` ajustado a ≥3:1 contra la superficie, `brandOnPrimary` elegido
entre `#ffffff`/`#000000` para maximizar contraste, garantizado matemáticamente ≥~4.58:1 según el propio
comentario del código, líneas 23-31). Esto tiene una consecuencia real para las 3 tipografías elegidas:
**la función garantiza que el PAR DE COLORES pasa AA de texto normal (4.5:1) por un margen ajustado
(~0.08), pero no sabe nada del grosor de trazo, el peso ni el tamaño con el que ese color se pinta** — dos
combinaciones pueden compartir el mismo ratio numérico y verse muy distintas de legibles según la fuente.

Contra las 3 elecciones de este documento:

- **Contemporáneo (Geist):** sin riesgo nuevo. El token actual usa peso 600 para titulares (`globals.css:298`),
  nunca los extremos delgados (100-300) del eje variable de Geist. Bajo riesgo.
- **Artesanal (Space Mono):** sin riesgo de contraste por finura — Bold (700) es, por diseño, un trazo
  grueso; una monoespaciada bold sobre `brandPrimary`/`brandOnPrimary` es, si acaso, MÁS legible que la
  media, no menos. Bajo riesgo.
- **Editorial (Fraunces) — el caso real a vigilar.** Fraunces cubre pesos desde 100 (Thin) hasta 900
  (Black) en el MISMO archivo variable. La regla `10a` R1 ("la marca es relleno, nunca texto") ya mitiga
  el escenario más peligroso — el color de marca casi nunca es el color del TEXTO, así que el margen
  ajustado de `contrastVsText` rara vez se combina con Fraunces en pesos bajos. **El riesgo real y
  explícito que sí puede ocurrir:** si una futura pieza editorial pinta una etiqueta o metadato pequeño
  (p. ej. una fecha o un "Cambiar" del recibo) en Fraunces a un peso bajo (100-300) y, además, en itálica
  (sección 3 la deja diferida, pero no descartada) — el contraste NUMÉRICO seguiría pasando 4.5:1 porque
  `getAccessibleBrandColors` no lo reevaluaría de otra forma, pero la legibilidad PERCIBIDA a tamaño
  pequeño con trazos finos e inclinados sería peor de lo que el número sugiere. **Recomendación explícita
  para Developers:** cualquier texto que use el color de marca (`--brand-primary`/`--brand-on-primary`)
  con Fraunces debe fijarse en un peso ≥500 y nunca en itálica por debajo de 18px — una regla de uso, no
  un cambio de la función de contraste, que sigue siendo correcta para lo que mide (color, no tipografía).

---

## 6. Siguiente paso (no ejecutado aquí)

Este documento no descarga ningún archivo ni toca `globals.css`/`layout.tsx`. El siguiente paso es
Developers ejecutando la Fase 2 de `16c` §5 ("Añadir Editorial y Artesanal como capas de tokens +
estrategia de tipografía"): descargar los 2 `.woff2` nuevos, cablear `next/font/local`, y corregir el
token `--font-mood-heading-weight` de Artesanal de `600` a `700` (riesgo 4.1 de este documento) antes de
medir con `next build` real.
