# 14b — Runbook: dominio de producción y verificación en Resend

Tarea del tracker: `hito14-domain-email-runbook`. Solo lectura del código (sin cambios): se leyó `apps/api/src/infrastructure/email/email-identity.ts`, `.env.example` y `docs/hitos/12c_m3_emails_operator.md` (HEAD `427e395`) para confirmar qué variable de entorno consume el código y en qué formato.

**Quién ejecuta esto:** el founder, en persona. Comprar un dominio y verificarlo en la cuenta de Resend requiere pago y acceso a cuentas propias (registrador, panel DNS, cuenta de Resend); ningún agente puede hacerlo. Este documento es la guía paso a paso, no la ejecución.

**Por qué hace falta:** hoy `RESEND_FROM_EMAIL` no está definida en producción (o usa el placeholder de `.env.example`), así que `email-identity.ts` cae en `DEFAULT_FROM_ADDRESS = "onboarding@resend.dev"` — el sandbox compartido de Resend. Ese sandbox solo entrega a la propia cuenta de Resend del founder, nunca a un cliente real. Una vez el dominio esté verificado, el único cambio necesario es esa variable de entorno: el código ya está listo (Hito 12 M3), no hace falta tocar ni una línea.

---

## 1. Elegir y comprar el dominio (o, mejor, un subdominio dedicado)

1. Si el negocio ya tiene un dominio principal (p. ej. `tudominio.com`) que también sirve la web de marketing o el portal público, **no lo uses directamente para enviar emails transaccionales**. Usa un subdominio dedicado solo para envío, por ejemplo:
   - `mail.tudominio.com`
   - `send.tudominio.com`
   - `notificaciones.tudominio.com`

   **Motivo:** la reputación de envío (si Gmail/Outlook empiezan a marcar los emails como spam por volumen, quejas o un DNS mal configurado) queda aislada en el subdominio. El dominio raíz — y con él la web, el correo corporativo si lo hay, etc. — no se ve afectado.

2. Si todavía no hay ningún dominio, cómpralo en cualquier registrador (Namecheap, Cloudflare Registrar, Google Domains/Squarespace, GoDaviy, IONOS...). No hay ninguna dependencia del código con un registrador concreto: Resend solo necesita poder añadir registros DNS al dominio, y eso lo permite cualquiera.

3. Una vez tengas el dominio (o el dominio principal ya existente sobre el que vas a crear el subdominio), pasa al panel de Resend.

---

## 2. Añadir el dominio en Resend y configurar el DNS

1. Entra en el [panel de Resend](https://resend.com/domains) → **Add Domain**.
2. Escribe el dominio o subdominio elegido en el paso 1 (p. ej. `mail.tudominio.com`). Confírmalo.
3. Resend genera automáticamente una lista de registros DNS **específicos de tu dominio** (los valores — el contenido de cada CNAME/TXT, las claves DKIM — los genera Resend en el momento; no existen de antemano y no deben copiarse de ningún ejemplo, ni siquiera de este documento). Vas a tu panel DNS del registrador (o de Cloudflare, si el DNS está delegado ahí) y añades cada uno tal cual Resend lo muestra. Los tipos de registro que vas a ver, y qué hace cada uno:

   | Registro | Tipo | Qué hace |
   |---|---|---|
   | **SPF** | `TXT` | Le dice a los servidores de correo receptores (Gmail, Outlook...) qué servidores están autorizados a enviar en nombre de tu dominio. Sin este registro, un receptor puede tratar el email como sospechoso porque, técnicamente, cualquiera podría estar falsificando el remitente. |
   | **DKIM** | `CNAME` (a veces `TXT`, según cómo lo presente Resend) | Añade una firma criptográfica a cada email saliente. El receptor consulta la clave pública publicada en ese registro y verifica que el email no fue alterado en tránsito y que realmente salió de un servidor autorizado por Resend para tu dominio. Suele venir como 2–3 registros CNAME con nombres tipo `resend._domainkey` (el valor exacto lo da Resend). |
   | **DMARC** | `TXT` | Define qué debe hacer un receptor cuando un email dice venir de tu dominio pero falla SPF o DKIM (rechazarlo, ponerlo en cuarentena/spam, o no hacer nada) y a dónde mandar los informes de esos fallos. Normalmente vive en `_dmarc.<tu-subdominio>` como un TXT con una política (`p=none`, `p=quarantine` o `p=reject`). Empezar con `p=none` es razonable mientras se confirma que todo el flujo funciona; endurecerlo después es una decisión del founder, no de este runbook.

4. Guarda los cambios en el panel DNS. No borres ni modifiques ningún registro existente del dominio que no sea uno de los que Resend pidió — especialmente si el dominio raíz ya tiene su propio SPF/DMARC para correo corporativo (Gmail Workspace, Outlook 365...): un segundo registro SPF en el mismo nombre rompe la validación. Si usas un subdominio dedicado (recomendado en el paso 1), este riesgo desaparece porque el subdominio no tiene registros previos.

---

## 3. Propagación DNS y confirmación en Resend

1. La propagación DNS típica tarda entre **unos minutos y 24–48 horas**, según el TTL configurado y el registrador. En la práctica, para un dominio o subdominio nuevo sin registros previos, suele confirmarse en menos de 1 hora.
2. Para comprobar que Resend ya ve los registros, en el propio panel de Resend (`resend.com/domains` → tu dominio) hay un botón **Verify DNS Records** (o similar): pulsándolo, Resend vuelve a consultar el DNS público y actualiza el estado de cada registro (SPF, DKIM, DMARC) a verificado o pendiente.
3. El dominio pasa de estado **Pending** a **Verified** en el panel cuando los tres tipos de registro están correctos. Solo entonces Resend permite enviar desde una dirección `@ese-dominio` fuera del sandbox.
4. Si un registro queda en rojo pasadas varias horas, la causa más habitual es: el registro se creó con el nombre equivocado (falta o sobra el nombre del subdominio, o se duplicó el dominio en el nombre — muchos paneles ya añaden el dominio base automáticamente), o el TTL del proveedor DNS lo está cacheando. Se puede verificar externamente con `dig TXT <nombre-exacto-que-pide-resend>` o `dig CNAME <nombre-exacto-que-pide-resend>` desde una terminal antes de reintentar en el panel de Resend.

---

## 4. Cambiar `RESEND_FROM_EMAIL` en producción

Una vez el dominio aparece como **Verified** en Resend:

1. En el entorno de producción (donde corra `apps/api`), define o actualiza la variable de entorno:
   ```
   RESEND_FROM_EMAIL="Core Reservas <reservas@mail.tudominio.com>"
   ```
   sustituyendo `mail.tudominio.com` por el subdominio/dominio verificado y `reservas` (o el local-part que prefieras: `notificaciones`, `no-reply`, `hola`...) por la dirección que quieras usar. El local-part no necesita existir como buzón real de correo entrante — Resend solo envía, no requiere que alguien pueda leer respuestas ahí — salvo que quieras poder recibir respuestas en esa misma dirección.

2. **Formato exacto que espera el código** (`apps/api/src/infrastructure/email/email-identity.ts`, función `parseSender`): acepta dos formas —
   - `Nombre <direccion@dominio>` (con o sin comillas alrededor del nombre) — el nombre aquí es el de la **plataforma**, usado solo en los emails al Operator (`composePlatformSender`); en los emails al cliente final este nombre se **ignora y se sustituye siempre** por el `Tenant.name` saneado (`composeCustomerEnvelope`), por diseño del Hito 12 M3 (marca blanca).
   - una dirección desnuda `direccion@dominio` — en ese caso el nombre de plataforma para el Operator cae a `PLATFORM_NAME` (o al valor por defecto `"Core Reservas"` si esa variable tampoco está definida).

   La dirección debe cumplir un patrón estricto: local-part ASCII (`[A-Za-z0-9._%+-]{1,64}`) arroba dominio ASCII con al menos un punto — sin espacios, sin `<>` extra, sin caracteres de control. **Si el valor no es válido, `parseSender` lanza `EmailIdentityError` y el envío falla cerrado** (no sale ningún email, nunca sale uno con un remitente mal formado) — así que copia la dirección tal cual, sin espacios accidentales ni comillas curvas si la editas a mano.

3. No hace falta tocar `PLATFORM_NAME` a menos que quieras cambiar cómo se llama la plataforma en los emails internos al Operator (por defecto `"Core Reservas"`).

4. Redespliega/reinicia `apps/api` para que recoja la variable nueva (según cómo esté desplegado — `.env` de producción, panel de variables del hosting, secret manager...; este runbook no asume un proveedor concreto).

---

## 5. Checklist de prueba real tras verificar

Con el dominio verificado y `RESEND_FROM_EMAIL` ya apuntando a él en producción:

- [ ] Crear (o usar) una reserva real de prueba en un tenant, con el email de contacto del cliente puesto a la dirección de **un tercero real** que puedas revisar (Gmail, Outlook, iCloud propios pero DIFERENTES de la cuenta usada para la cuenta de Resend — nunca la propia dirección de la cuenta de Resend, porque esa siempre recibe aunque el dominio no esté verificado y no prueba nada).
- [ ] Confirmar que el email de confirmación (`booking-confirmed`) **llega** a la bandeja de entrada de esa dirección de tercero en un tiempo razonable (minutos).
- [ ] Confirmar que **no cae en spam/promociones** — revisar esas carpetas también, no solo la bandeja principal.
- [ ] Abrir el email y comprobar que el remitente visible es **el nombre del negocio** (`Tenant.name`, p. ej. "Estudio Sol"), no `Core Reservas`, no `onboarding@resend.dev`, ni una dirección genérica sin nombre — esto es lo que garantiza `composeCustomerEnvelope` en `email-identity.ts` con un `RESEND_FROM_EMAIL` válido.
- [ ] Repetir la misma prueba con el flujo de rechazo (`booking-cancelled` / "No hemos podido confirmar tu solicitud") para confirmar que también usa el remitente nuevo.
- [ ] Provocar (o esperar) una notificación al Operator (`new-booking-pending`) y confirmar que esa sí muestra la marca de plataforma (`Core Reservas` o el valor de `PLATFORM_NAME`), no el nombre del tenant — es el comportamiento esperado, distinto del email al cliente.
- [ ] En el panel de Resend (`resend.com/emails` o el log de actividad), confirmar que los tres envíos de prueba aparecen como **Delivered**, no `Bounced` ni `Complained`.
- [ ] Si algo fallara (cae en spam, `Bounced`, remitente incorrecto): no reintentar a ciegas — revisar primero que el DNS sigue en verde en el panel de Resend (un registro puede caducar o borrarse por error) antes de repetir la prueba.

---

## Resumen para quien solo quiere los tres pasos críticos

1. Comprar/usar un subdominio dedicado (p. ej. `mail.tudominio.com`) → añadirlo en Resend → poner los registros SPF (TXT), DKIM (CNAME/TXT) y DMARC (TXT) que Resend genere, exactamente como los muestre el panel.
2. Esperar a que el panel de Resend marque el dominio como **Verified** (minutos a 48h; normalmente menos de 1h).
3. Cambiar `RESEND_FROM_EMAIL="Nombre <direccion@ese-dominio>"` en el entorno de producción de `apps/api` y probar con una reserva real a un tercero externo antes de considerar el piloto listo para clientes reales.
