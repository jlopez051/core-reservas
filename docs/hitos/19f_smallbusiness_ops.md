# Hito 19f — Evaluación operativa (Small Business / COO): ¿puede el founder sostener esto solo?

**Fecha:** 2026-09-30. **Autor:** COO, Small Business Dept. **Tarea del tracker:**
`hito19-smallbusiness-ops-assessment` (registrada y arrancada por el CEO; esta entrega es el memo,
el `task submit`/`review` los hace el CEO). Documento de solo lectura — no se ha tocado código.

**Método:** verificado contra `docs/hitos/15c_piloto0_validacion.md`, `14e_concierge_onboarding_runbook.md`,
`14b_domain_email_runbook.md`, `14c_legal_privacy_review.md`, `14d_copy_signoff_followup.md`,
`14a_deployment_topology_cto.md`, `CEO-decision-proximo-hito.md`, `11c_hoja_de_ruta_ceo.md` y
`.claude/company/project.json`. No se asume nada que no esté escrito en esos documentos o en el propio
`CLAUDE.md` raíz.

**Pregunta que este memo responde, sin optimismo:** con el founder como único operador, sin equipo y sin
presupuesto para contratar, ¿qué camino es realmente sostenible — pilotar hoy con portal+dashboard, o
pilotar con el bot de WhatsApp desde el día uno?

---

## 0. Hecho de partida que cambia la pregunta

El founder ya tomó esta decisión una vez, el 2026-09-21 (`CEO-decision-proximo-hito.md` línea 25):
**"el founder aparca el bot de WhatsApp hasta tener un producto pulido"**. Este memo no descubre un
dato nuevo — confirma, con la evidencia operativa que faltaba, que esa decisión de hace 9 días fue la
correcta y que revertirla ahora sería asumir una carga que ningún operador único puede sostener.

---

## 1. Qué exige arrancar un piloto real HOY (portal + dashboard, sin bot)

**El runbook de onboarding (14e) alcanza para el ALTA, pero NO alcanza solo para tener un piloto en
producción real todavía.** Hay una distancia real entre "demostrar el producto" y "que clientes reales del
negocio piloto reserven de verdad", y hoy solo la primera está resuelta:

| Pieza | Estado hoy | Qué falta para uso real (no demo) |
|---|---|---|
| Alta del `Tenant` (curl + seed script) | Listo, verificado contra código (14e) | Nada — funciona tal cual, lo ejecuta el founder a mano |
| Demo/conversación de venta (15c) | Lista, diseñada explícitamente para NO necesitar despliegue (en persona o videollamada, sin enlace público) | Nada — esto es correcto tal cual está |
| **Despliegue en producción** | **No existe.** Hoy corre en `localhost`. Sin `Dockerfile`, sin dominio, sin servidor (14a) | Opción A de 14a: VPS 10-50 USD/mes + escribir 2 `Dockerfile`s o configurar pm2/systemd + proxy de borde (Caddy) — medio día a un día de trabajo técnico |
| **Dominio + email real a clientes** | No verificado. Emails salen del sandbox de Resend (`onboarding@resend.dev`), no llegan de forma fiable a terceros (14b) | Comprar subdominio (~10-15 USD/año) + añadir 3 registros DNS + esperar verificación (minutos a 48h) — checklist ya escrito en 14b |
| **Aviso de privacidad** | Texto propuesto por Legal (14c), **NO aplicado todavía** al código (`public-copy.ts` sigue con el texto de una frase, sin firma de Marketing ni cambio de Developers) | Aplicar el texto ya redactado — tarea de horas, no de días; sigue sin política de privacidad completa (gap aceptado y comunicado, no bloqueante para un Piloto 0 de confianza personal) |
| Copy sin firmar | Quedan 2 claves sueltas (`step1.closedNow.*`) sin firmar (14d) | Menor — solo afecta al caso borde "negocio cerrado hoy", firma pendiente de otra ronda |
| **Soporte/fallos** | Runbook de fallos ya documentado (14e §4): sin recuperar contraseña, sin reprogramar, precios no visibles al cliente — el founder es el único punto de recuperación (repetir el seed script) | Nada nuevo que construir — es responder personalmente, ya está previsto y comunicado por diseño en el guion de venta (15c) |

**Conclusión de esta sección:** el camino portal+dashboard NO está listo para un piloto real hoy mismo en
el sentido estricto de "un cliente del negocio piloto reserva desde su móvil" — falta desplegar y verificar
dominio. Pero es trabajo acotado, ya documentado paso a paso (14a + 14b), del orden de una tarde de trabajo
técnico más una espera de propagación DNS (hasta 48h, normalmente <1h) — cabe en una semana de calendario
sin pedirle al founder una habilidad que no tenga ni gasto que no pueda pagar (10-50 USD/mes + ~15 USD/año
de dominio).

### Si además hubiera que soportar el bot de WhatsApp desde el día uno

Todo lo de la tabla anterior sigue siendo necesario (el bot no sustituye el despliegue ni el dominio) y se
le añade, verificado contra `CEO-decision-proximo-hito.md` línea 10: **"En el código no existe ningún
módulo de WhatsApp"** — solo un campo `whatsappNumber` guardado como dato, sin lógica alguna detrás. Esto
no es "activar una opción", es construir un módulo entero desde cero, y el propio `CLAUDE.md` raíz (§3, §4)
le impone reglas no negociables que hoy no existen en ningún archivo:

- Rate limiting y delays simulados anti-baneo (§3) — código nuevo, sin el cual el número del negocio piloto
  puede acabar bloqueado por WhatsApp.
- Rechazo educado de audio/imagen/documento/sticker, siempre a texto (§3) — código nuevo.
- **Fallback a humano tras 2 fallos de comprensión, con evento de alerta al Dashboard (§3)** — esta es la
  pieza que cambia la naturaleza de la carga del founder (ver §2).
- Nuevo endpoint público (el webhook del bot) — dispara el gate de aprobación explícita del §4.4 del
  `CLAUDE.md` antes de escribir una sola línea.
- Gestión de secretos: tokens de sesión de WhatsApp nunca en logs (§4) — disciplina nueva a mantener.
- Verificación/aprobación de la API oficial de WhatsApp Business (si se usa la vía oficial, como recomienda
  el propio CTO en el memo aparcado de `11c`) — proceso de Meta fuera del control del founder, puede tardar
  días o semanas, no es una tarea de una tarde.

No hay ningún documento en el repo que estime este trabajo en tiempo — es intencionadamente así, porque el
founder lo aparcó antes de que nadie lo diseñara en detalle (`CEO-decision-proximo-hito.md` línea 30: "Se
retomará con un memo del CTO antes de escribir código"). Sin ese memo, cualquier cifra de "cuánto tardaría"
sería inventada. Lo único verificable hoy es: parte de cero, toca la superficie más sensible del sistema
(secretos, endpoint público, integración externa), y activa como mínimo un gate de aprobación del propio
`CLAUDE.md` antes de empezar.

---

## 2. Carga operativa comparada del founder — la pregunta real

No es una comparación técnica, es una comparación de **cómo suena el día del founder** en cada camino.

**Camino A — Portal + Dashboard, sin bot:**
- El founder revisa el Dashboard cuando le viene bien — entre la llamada a un proveedor y recoger a los
  niños del cole, como dice la carta de este departamento. Confirma o cancela con un clic. Es trabajo
  **asíncrono**: nadie espera una respuesta en los próximos 3 minutos.
- El único soporte reactivo es "el negocio piloto pierde su contraseña" o "algo no carga" — sucesos
  infrecuentes, con receta ya escrita (repetir el seed script, mirar `GET /api/bookings`).
- El alcance del piloto (15c §1) está deliberadamente acotado a 1-3 `Resources`, catálogo corto, un solo
  negocio de confianza — diseñado para que la carga de un solo operador sea manejable, y el propio documento
  ya incluye como señal de fracaso "más de una sesión de rescate técnico por semana" — es decir, el propio
  equipo de ventas ya construyó el límite de sostenibilidad en el guion.

**Camino B — Portal + Dashboard + Bot desde el día 1:**
- Todo lo de A, más un canal que **no tiene horario de oficina**: un mensaje de WhatsApp puede llegar a
  cualquier hora, y la propia constitución del proyecto (§3) obliga a que, tras 2 fallos del bot, se dispare
  una alerta de "requiere atención humana" — y ese humano es el founder, en tiempo real, indefinidamente,
  para cada conversación que se tuerza. Esto convierte una parte del trabajo de asíncrono a **semi-síncrono**:
  no es una notificación que se puede dejar para la tarde sin coste, porque cada bot fallido es un cliente del
  negocio piloto esperando respuesta ahora mismo, en el WhatsApp de otro negocio.
- Antes de que exista un solo mensaje, hay semanas de trabajo de ingeniería sin estimar, sobre la superficie
  más sensible del sistema (secretos, endpoint público nuevo), con un gate de aprobación de por medio.
- El riesgo de baneo del número de WhatsApp del negocio piloto (si el anti-spam falla) no es un bug interno
  — es un fallo que el propio negocio piloto sufre de cara a SUS clientes, con el founder como único
  responsable de arreglarlo.

**Lectura honesta:** el Camino A tiene un techo de carga conocido y ya paramétrizado por el propio equipo de
ventas (1 sesión de rescate/semana = señal de alarma). El Camino B no tiene techo conocido — depende de
cuántas conversaciones fallen 2 veces, cuántas horas del día el founder puede estar de guardia, y de un
desarrollo que todavía no se ha dimensionado. Un operador único sin equipo no puede comprometerse de forma
responsable a una carga que ni siquiera está medida.

---

## 3. Recomendación

**Arrancar el Piloto 0 con portal + dashboard, sin bot, en esta secuencia y no otra:**

1. Desplegar producción con la Opción A de `14a` (VPS ~10-50 USD/mes) y verificar el dominio en Resend
   (`14b`, ~15 USD/año) — esto es lo único que falta para pasar de "demo en persona" a "piloto real". Tarde
   técnica + días de espera de DNS.
2. Aplicar el texto de privacidad ya redactado por Legal (`14c`) a `public-copy.ts` — horas, ya escrito,
   solo falta que Marketing lo firme y Developers lo aplique.
3. Ejecutar `14e` con el primer negocio piloto real, tal cual está escrito — ya es concierge, ya está
   pensado para un operador único, ya declara sus límites en voz alta al negocio (§4 del propio runbook).
4. Mantener el bot de WhatsApp aparcado — no por falta de ambición, sino porque hoy sumaría una obligación
   de soporte en tiempo real, sin techo conocido, encima de un producto que todavía no ha demostrado que un
   solo negocio real lo use de verdad. Retomarlo, si acaso, DESPUÉS de que el Piloto 0 confirme señales
   reales de negocio (15c §5) — y con el memo técnico del CTO que el propio founder ya pidió como condición
   antes de escribir código.

**No es una decisión técnica ni de marketing — es una lectura de capacidad.** El camino A cabe en lo que un
founder puede sostener solo, entre llamadas de proveedor y recoger a los niños. El camino B, hoy, no cabe:
pide guardia en tiempo real sin límite conocido, encima de semanas de ingeniería sin estimar, antes de saber
si el negocio piloto siquiera quiere pagar por la versión simple.

---

## Referencias

- `docs/hitos/15c_piloto0_validacion.md` — guion comercial y criterios de éxito/fracaso del Piloto 0.
- `docs/hitos/14e_concierge_onboarding_runbook.md` — checklist técnico de alta, ya listo para un operador único.
- `docs/hitos/14a_deployment_topology_cto.md` — opciones de despliegue, coste y complejidad reales.
- `docs/hitos/14b_domain_email_runbook.md` — pasos y coste para email real a clientes.
- `docs/hitos/14c_legal_privacy_review.md` — texto de privacidad propuesto, no aplicado todavía.
- `docs/hitos/14d_copy_signoff_followup.md` — estado de firma de copy, 2 claves pendientes.
- `docs/hitos/CEO-decision-proximo-hito.md`, `docs/hitos/11c_hoja_de_ruta_ceo.md` — decisión previa del
  founder de aparcar el bot (2026-09-21), confirmada aquí, no revisada.
- `.claude/company/project.json` — brief del proyecto ("MVP de reservas vía WhatsApp y Dashboard") y estado
  de tareas.

## Disclaimer

Este memo es una lectura operativa de capacidad, no una estimación de ingeniería vinculante. Cualquier cifra
de tiempo para el módulo de WhatsApp requiere el memo técnico del CTO que el propio founder ya condicionó
antes de escribir código (`CEO-decision-proximo-hito.md`). Cualquier decisión sobre privacidad de datos
requiere revisión de un profesional del derecho antes de publicar nada (ver disclaimer de `14c`).
