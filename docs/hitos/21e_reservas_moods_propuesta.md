# Hito 21e — Página de reservas en Contemporáneo y Artesanal: propuesta

Estado: APROBADA por Juan el 2026-10-02 ("Aprobado a": dirección de ambos Moods y titular corto, opción A). Implementación: `21e_reservas_moods_implementacion.md`.
Maquetas: artefacto "Página de reservas v3" (enlace en el hilo del proyecto).
Base: `main` en 66e43e7 (Hito 21c). Paletas y fuentes: las de Hito 21a, sin cambios.

## 1. Qué pidió Juan (2026-10-02)

"Cambiar el estilo y diseño de la página de reservas de los moods contemporáneo y artesanal, el otro se ve bien."
Editorial no se toca. La landing `/{slug}` y la vista previa de Ajustes van en otro hilo.

## 2. Diagnóstico (capturas de `/{slug}/reservar`, 1440 y 390 px)

- La cabecera ocupa todo el ancho por encima del panel de fotos y no se alinea con el formulario (logo sobre la
  columna de imágenes, "Paso 1 de 3" suelto a la derecha).
- Contemporáneo conserva la Dirección 1 "Recibo" (Hito 12 M5): resumen en monoespaciada con borde rasgado,
  duraciones y precios en monoespaciada, tres cajas sueltas de servicio.
- Artesanal: sombra dura desplazada en fichas y resumen, huecos de hora con media caja vacía discontinua, tira de
  días que se corta sin indicarlo ("DOM 11").
- Progreso mínimo en ambos (barra de 4 px o tres rayas) sin nombre de paso.

## 3. Propuesta

### 3.1 Contemporáneo, "Mostrador"
- ≥1440 px: fotos a altura completa en la columna izquierda; la cabecera (logo 36 px, nombre, línea "Sin registro…")
  pasa a la columna del formulario con un indicador de pasos con nombre (Servicio, Horario, Tus datos).
- Servicios: una lista con separadores, nombre y duración en sans, precio a la derecha en cifras tabulares, flecha.
- Resumen "Tu solicitud": tarjeta normal (sin monoespaciada ni borde rasgado), filas Servicio / Día y hora / Con
  quién, total "En el negocio" y botón "Continuar" en escritorio. En móvil, una línea encima del paso con "Cambiar".
- Paso 2: semana de 7 casillas con flechas de semana (no se corta), control segmentado con iniciales para recursos,
  horas en rejilla agrupadas por mañana y tarde.

### 3.2 Artesanal, "Taller"
- ≥1440 px: columna de tinta (`--sidebar` del Mood, como la barra del panel) con nombre, hasta dos fotos con la esquina
  asimétrica del Mood (o `.mood-pattern`) y los pasos en vertical; cada paso hecho muestra lo elegido y su "Cambiar".
  El resumen deja de ser una tarjeta aparte en esa anchura.
- <1440 px: banda de tinta a todo el ancho con los pasos en horizontal; lo elegido en una ficha encima del paso.
- Servicios en fichas suaves (borde fino, esquina asimétrica, sin sombra dura), nombre grande y precio en cifra grande.
- Paso 2: semana de 7 casillas grandes (día cerrado rayado), recursos como avatares redondos con iniciales, horas en
  cápsulas.

### 3.3 Común
- El color de marca solo marca lo elegido (día, hora, paso activo, botón principal), como fijó Hito 21a.
- Pasos 3 y 4 compartidos: solo heredan tokens y radios del Mood.

## 4. Cómo se implementa

- `types/mood-components.ts`: el contrato gana una forma de composición (`layout: "column-header" | "ink-rail" |
  "classic"`) y un `StepIndicator`; Editorial declara `"classic"` y su salida no cambia.
- `components/public/moods/contemporaneo.tsx` y `artesanal.tsx`: piezas nuevas; `booking-funnel.tsx` compone según
  `layout`. Estado y errores siguen en `hooks/use-booking-funnel.ts`.
- Textos: los firmados se mantienen. Claves nuevas (nombres de pasos, "En el negocio", "Continuar") van a
  `lib/public-copy.ts` en `UNSIGNED_COPY_KEYS`.
- Verificación: capturas a 1440 y 390 px en los tres Moods (Editorial igual píxel a píxel), teclado, sin scroll
  horizontal, `npm run typecheck`, `lint:client`, `npm test`.

## 5. Puertas de aprobación

Ninguna: sin migración, dependencias, endpoints ni cambios de autenticación.

## 6. Decisión pendiente

Titular del paso 1 ("Reserva en {negocio} con solo 2 datos: tu nombre y tu teléfono"): recomendado acortarlo a
"Reserva en {negocio}" y pasar la frase de los 2 datos al subtítulo, solo en estos dos Moods. Alternativa: mantenerlo
a menor tamaño.
