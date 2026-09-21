# Memo del CEO: próxima decisión lógica (2026-09-21)

Basado en la lectura de los informes 01–10b, `docs/architecture.md`, los dos informes de `appsec-review` y el tracker (rev. 191, 0 tareas abiertas).
Recomendación del CEO, no decisión: el founder decide.

## 1. Dónde estamos

- **Construido y commiteado (HEAD `fdc9379`):** backend multi-tenant, auth y RBAC, dashboard completo, portal público de reservas, email al Operator y al cliente final, ciclo de vida de la reserva con bloqueo optimista, nombre por reserva, validación de horario.
- **Aprobado y documentado como siguiente paso:** rediseño del portal (Dirección 1 "Recibo") más selector de fechas futuras, tras el fix de seguridad. Ese fix (SP1/SP2) ya estaba hecho: el registro estaba desfasado.
- **Objetivo del proyecto** (tracker y `CLAUDE.md` §1): MVP de reservas **vía WhatsApp** más dashboard. En el código **no existe ningún módulo de WhatsApp** (solo comentarios y el campo `whatsappNumber`). `docs/architecture.md` lo lista como pendiente.

## 2. Hallazgos de los informes que condicionan el siguiente paso

| # | Hallazgo | Fuente | Efecto |
|---|---|---|---|
| H1 | El backend **no limita cuánto se puede reservar por adelantado** en el portal público (una reserva a 2031 se acepta). Hoy pasa desapercibido porque el portal solo ofrece "hoy". El selector de fechas futuras lo expone. | Búsqueda en `apps/api/src` (sin tope); `10b` P2 | Sin un tope, el selector abre un vector de abuso y de ocupación falsa. |
| H2 | No hay endpoint de huecos libres. Con varios días, los `409` de solape crecen, más aún por el sesgo a `resources[0]`. | `10b` §4, `08c` | Decidir si se acepta o si se aprueba un endpoint público de lectura (gate 4.4). |
| H3 | Dos revisiones de seguridad **nunca se ejecutaron**: Fase 4 (email) y Hito 9 Fase A. Desde entonces el endpoint público cambió tres veces (email del cliente, `contactName`, validación de horario). | `08f` §9, `09c` §8 | Deuda de seguridad sobre el único endpoint público de escritura. |
| H4 | Resend está en sandbox: solo entrega a la dirección propietaria de la cuenta. Aparece en 5 informes (08f, 09c, 09d, 09g, 09h). **Corrección del CEO (2026-09-21, aportada por el founder):** el envío SÍ se ha visto llegar a un buzón, probado una vez con la cuenta del propietario; funciona. Lo no probado es la entrega a direcciones de terceros. | Informes citados; dato del founder (no verificado por el CEO) | La funcionalidad no está en duda. Para clientes reales hace falta verificar un dominio en Resend; es una tarea de configuración externa, no de desarrollo. |
| H5 | Zona horaria: "hoy" del negocio puede no ser "hoy" del cliente cerca de medianoche; la UI no lo dice. | `09h` §6, `10b` H8 | Debe resolverse dentro del selector de día. |
| H6 | Nada de producción: sin CI, sin despliegue, `trust proxy = false` solo vale sin proxy. | `architecture.md`, `08b` | Hito posterior; no bloquea el siguiente paso. |

## 3. Decisión recomendada

**Aprobar un "Hito 10 acotado" con un paso previo obligatorio de seguridad.** (Actualización 2026-09-21: el founder aparca el bot de WhatsApp hasta tener un producto pulido; el Blueprint de WhatsApp que se proponía en paralelo queda descartado por ahora.)

Orden:
1. **Pasada de `appsec-review` consolidada (CTO), solo lectura.** Cubre el endpoint público tal como está hoy (Fase 4, Hito 9 A, `contactName`, horario) y el diseño del selector de fechas. Sin gates. Es la condición previa a exponer fechas futuras.
2. **Hito 10: Portal v2**, Dirección 1 "Recibo" más selector de fechas futuras con tope de antelación y etiquetado de zona horaria. Sin fuentes nuevas, sin endpoints, sin migraciones (según `10a`/`10b`).
3. ~~Blueprint del bot de WhatsApp~~ **Aparcado por el founder** hasta tener un producto pulido. Se retomará con un memo del CTO antes de escribir código: su elección técnica dispara gates (dependencias 4.2; webhook público 4.4 con la API oficial).

## 4. Lo que necesito del founder (números y permisos)

1. **Tope de antelación** para reservas públicas. Recomiendo **14 días**.
2. **Disponibilidad:** recomiendo **no** crear el endpoint de huecos en v1; aceptar los `409` con el mensaje de recuperación ya implementado y medir. Si prefiere el endpoint, es un gate 4.4 aparte.
3. **Medición de conversión:** sí o no. Requiere endpoint (4.4) o dependencia (4.2); `10b` §5 describe una alternativa sin gate.
4. **Resend:** el envío funciona con la cuenta propietaria. Para que llegue a clientes reales hace falta un dominio verificado. ¿Cuándo? Solo bloquea el primer piloto, no el desarrollo.
5. **Copy:** ¿Marketing firma el resto del mensaje de error de horario dentro del Hito 10?
6. ~~WhatsApp: ¿autoriza el Blueprint en paralelo?~~ Resuelta: el founder lo aparca.

## 5. Por qué esta y no otra

- **Rediseño primero, sin más:** ignoraría H1 y H3. Abrir fechas futuras sin tope ni revisión amplía la superficie del endpoint público más expuesto.
- **WhatsApp primero:** descartado por decisión del founder hasta tener un producto pulido.
- **Producción primero (H6):** prematuro. El envío ya funciona con la cuenta propietaria (H4); el dominio verificado se necesita justo antes del primer piloto.

## 6. Riesgos de la recomendación

- Los Blueprints de Diseño y Marketing traen puntuaciones y medidas de maqueta no validadas en dispositivo real.
- Solo se ha probado en Chromium; Safari, Firefox y móvil real siguen sin cubrirse.
- Esta recomendación es de un solo asistente; ningún otro departamento la ha contrastado.
