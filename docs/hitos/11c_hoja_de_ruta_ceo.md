# Hoja de ruta hacia un producto pulido: síntesis del CEO (2026-09-21)

Sintetiza `CEO-decision-proximo-hito.md`, `11a_pulido_developers.md` y `11b_pulido_marketing.md`. WhatsApp queda aparcado por decisión del founder.
Recomendación del CEO, no decisión. Revisión de un solo asistente; ningún hallazgo nuevo se ha reproducido con Docker (apagado en este equipo).

## 1. Correcciones al memo previo del CEO

- **H6 ("producción no bloquea") era incorrecto.** Developers halla S-1, que verifiqué por lectura de código: el navegador llama a `/api/...` en `apps/web`, Next lo reenvía por rewrite (`next.config.ts`) y la API cuenta por `req.ip` con `trust proxy = false`. Para la API todos los clientes comparten una IP: 5 solicitudes/10 min y 20/24 h para toda la plataforma. Los comentarios de `app.ts` y `apps/api/CLAUDE.md` ("ningún proxy") son falsos por esa vía. Es un fallo funcional para un piloto, no una mejora.
- **Resend:** el envío funciona (dato del founder). Falta dominio verificado y prueba a un tercero antes del piloto; se pide ya por la latencia de DNS.
- **Orden de la revisión de seguridad:** Developers tiene razón: debe ir DESPUÉS del tope de antelación y de la corrección de S-1, o revisaría código que va a cambiar. Bloquea al selector de fechas, no al rediseño visual.
- **Medición:** Marketing tiene razón: "sí o no" era un falso dilema. Se mide sin gates (consultas a BD, panel de Resend, observación de pilotos).
- **Zona horaria:** se mantiene mi punto. 09h resolvió la rejilla y la hora enviada, no el etiquetado de zona/día en el selector.

## 2. Acuerdos entre los tres

Fechas futuras con tope de antelación; emails sin marca "Core Reservas"; el Operator no ve teléfono/email en la reserva; portal v2 Dirección 1 con lote P0 de accesibilidad y callejones; alta asistida (concierge) para el piloto 0; no construir el endpoint de huecos aún; empezar con un piloto, no con muchos.

## 3. Secuencia propuesta

| Hito | Contenido | Gates que dispara | Depende de |
|---|---|---|---|
| **M0** (founder, ya) | Pedir verificación de dominio en Resend; decidir topes, destino de despliegue y quién edita horarios en el piloto | Ninguno | - |
| **M1** | CI mínimo + script `npm test` (62 pruebas ya existen, hoy no hay runner) | 4.2 dudoso: añade scripts a `package.json`, no dependencias. Pido aprobación explícita | - |
| **M2** | Endurecimiento previo al piloto: corregir S-1 (límite por cliente real), tope de antelación, límite de intentos de login, guardia de secretos de ejemplo en producción, bloqueo por `Resource` contra la carrera de solape | **4.3** (auth, secretos, `trust proxy`, middlewares) | M1 recomendado |
| **M3** | Emails marca blanca (cabecera, pie, remitente, quitar "menos de un minuto"), el Operator ve teléfono/email y el enlace de su portal, callejones del portal (B2, B4, B5) | Ninguno | En paralelo a M2 (archivos distintos salvo revisión) |
| **M4** | `appsec-review` consolidada (CTO), solo lectura | Ninguno | M2 |
| **M5** | Portal v2 Dirección 1: piel, accesibilidad, lote P0 | Ninguno | Puede empezar ya |
| **M6** | Fechas futuras (selector, etiqueta de zona/día, tope) | Ninguno según 10a/10b | M2 + M4 |
| **M7** | Piloto 0: BD nueva (no la de desarrollo), runbook de alta concierge, aviso de privacidad (Legal humano), despliegue | 4.1 solo al aplicar migraciones en la BD nueva | M2-M6 |

## 4. Decisión inmediata recomendada

**Aprobar M1 y M2**, con el gate 4.3 explícito para esta lista cerrada: (a) clave del rate limit del POST público, (b) límite de intentos de login, (c) rechazo de secretos de ejemplo en producción, y (d) estrategia de `trust proxy` compatible con el rewrite. Es lo que desbloquea todo lo demás y es el único hallazgo que rompe el piloto tal como está.

## 5. Decisiones que necesito del founder

1. Aprobación de M1 (scripts en `package.json`) y del gate 4.3 de M2, con la lista de arriba.
2. Tope de antelación (recomiendo 14 días) y tope de `PENDING` por tenant (Developers pide un número).
3. Destino de despliegue del piloto (condiciona `trust proxy` y S-1).
4. Dominio para Resend y remitente por tenant.
5. Quién edita horario, zona y nombre en el piloto (hoy solo el founder, por API con clave de plataforma).
6. Texto de privacidad y revisión de Legal (si el piloto tiene clientes de la UE).
7. Precio y planes (Marketing los deja como preguntas, sin cifras).

## 6. Riesgos y límites

- Hallazgos de Developers marcados "no verificado" (S-1 reproducido, `npm audit`, rendimiento, Firefox/Safari/móvil, RGPD) siguen así.
- Verificado por el CEO por lectura: S-1, ausencia de límite de login, ausencia de caducidad de `PENDING`, marca en emails, "Citas de hoy", placeholder `acme-salon`. No confirmado por mí: secretos de ejemplo en `jwt.ts` y que `authenticate` no consulte la BD.
- Marketing y Developers coinciden en gran parte porque leyeron los mismos documentos; no son evidencia independiente de cliente real.
