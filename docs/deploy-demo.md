# Demo pública a coste cero (portfolio)

Despliegue de una demo de Core Reservas con el negocio ficticio Estudio Olivo, para enlazarla desde el portfolio.
Aprobado por Juan el 2026-10-26 (gates 4.1 y 4.3). Coste: 0 €.

| Pieza | Servicio | Notas |
|---|---|---|
| Web (`apps/web`) | Vercel Hobby | Proyecto 1. Uso personal y no comercial. |
| API (`apps/api`) | Vercel Hobby | Proyecto 2, Express sin configuración extra. |
| Base de datos | Neon Free | 1 GB, se duerme a los 5 min sin uso y despierta sola. No se pausa por inactividad. |
| Reinicio | GitHub Actions | `.github/workflows/demo-reset.yml`, cada noche a las 03:30 UTC. |

La base de Supabase no se toca: la demo usa su propia base en Neon.

## Qué queda distinto en la demo

- Sin emails: `RESEND_API_KEY` lleva un valor que no es una clave real, así que cada envío falla sin bloquear nada
  (comportamiento ya existente). El cliente ve el enlace de su reserva en el paso 4 del portal.
- Sin recordatorios: `BOOKING_REMINDERS_ENABLED=false`.
- Sin WhatsApp: no hay `WHATSAPP_ACCESS_TOKEN`.
- Las cuentas publicadas no pueden cambiar su contraseña: `DEMO_LOCKED_EMAILS`
  (`validation/demo-accounts.rules.ts`).
- Todo lo que cambien los visitantes se borra cada noche.

## Paso a paso

### 1. Base de datos en Neon

1. Entra en <https://neon.com> y regístrate con tu cuenta de GitHub.
2. Crea un proyecto: nombre `core-reservas-demo`, Postgres 17, región **AWS Europe Central 1 (Frankfurt)**.
3. En el panel del proyecto, pulsa **Connect**:
   - Con **Connection pooling** activado, copia la cadena. Es tu `DATABASE_URL`. Añádele al final
     `&pgbouncer=true&connect_timeout=15` (ya trae `?sslmode=require`).
   - Desactiva **Connection pooling** y copia la cadena. Es tu `DIRECT_URL` (déjala con `?sslmode=require`).
4. Guarda las dos en un sitio seguro. No las pegues en el repositorio ni en chats.

### 2. Secretos de GitHub

En <https://github.com/jlopez051/core-reservas> > **Settings** > **Secrets and variables** > **Actions** >
**New repository secret**, crea tres:

| Nombre | Valor |
|---|---|
| `DEMO_DATABASE_URL` | la `DATABASE_URL` de Neon |
| `DEMO_DIRECT_URL` | la `DIRECT_URL` de Neon |
| `DEMO_OPERATOR_PASSWORD` | la contraseña pública de la demo (mínimo 8 caracteres; se mostrará en el portfolio) |

### 3. Fusionar la rama y cargar la demo

1. Revisa y fusiona el pull request `deploy/demo` cuando el CI esté en verde.
2. En **Actions** > **Demo reset** > **Run workflow** > **Run workflow**. La primera vez crea las tablas y carga
   Estudio Olivo (unos 3-5 minutos). Debe terminar en verde.

### 4. Generar tres secretos de la aplicación

En tu ordenador, ejecuta este comando tres veces y guarda cada resultado:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Serán `JWT_SECRET`, `BOOKING_LINK_SECRET` y `PLATFORM_API_KEY` (tres valores distintos).

### 5. Proyecto de Vercel para la API

1. Entra en <https://vercel.com> y regístrate con GitHub (plan **Hobby**).
2. **Add New** > **Project** > importa `jlopez051/core-reservas` (si no aparece, pulsa **Adjust GitHub App
   Permissions** y dale acceso a ese repositorio).
3. Configuración antes de desplegar:
   - **Project Name**: `core-reservas-api`
   - **Root Directory**: `apps/api`
   - **Framework Preset**: Express (si no lo detecta, **Other**)
4. **Environment Variables** (todas en Production):

   | Nombre | Valor |
   |---|---|
   | `DATABASE_URL` | la de Neon con pooler |
   | `DIRECT_URL` | la directa de Neon |
   | `JWT_SECRET` | secreto 1 del paso 4 |
   | `BOOKING_LINK_SECRET` | secreto 2 del paso 4 |
   | `PLATFORM_API_KEY` | secreto 3 del paso 4 |
   | `RESEND_API_KEY` | `re_demo_sin_envio` |
   | `BOOKING_REMINDERS_ENABLED` | `false` |
   | `TRUST_PROXY` | `1` |
   | `DEMO_LOCKED_EMAILS` | `lucia@estudio-olivo.example,nerea@estudio-olivo.example` |
   | `DASHBOARD_ORIGIN` | de momento `https://core-reservas-demo.vercel.app` (se confirma en el paso 7) |
   | `PORTAL_BASE_URL` | de momento `https://core-reservas-demo.vercel.app` |

5. **Deploy**. Cuando termine, en **Settings** > **Build and Deployment** pon **Node.js Version** en `24.x`, y en
   **Settings** > **Functions** > **Function Region** elige **Frankfurt (fra1)**. Después, **Deployments** > el último
   > **Redeploy**.
6. Comprueba que `https://core-reservas-api.vercel.app/health` responde. Si el nombre ya estaba cogido, Vercel te da
   otra URL: apúntala.

### 6. Proyecto de Vercel para la web

1. **Add New** > **Project** > importa otra vez `jlopez051/core-reservas`.
   - **Project Name**: `core-reservas-demo`
   - **Root Directory**: `apps/web`
   - **Framework Preset**: Next.js
2. **Environment Variables** (Production):

   | Nombre | Valor |
   |---|---|
   | `API_ORIGIN` | la URL de la API del paso 5, sin barra final |
   | `PORTAL_BASE_URL` | `https://core-reservas-demo.vercel.app` (o la URL que te dé Vercel) |

3. **Deploy**. Igual que antes: Node.js `24.x`, región `fra1` y **Redeploy**.
   `API_ORIGIN` se fija al compilar: si la cambias, hay que volver a desplegar.

### 7. Cerrar el círculo

Si la web quedó en una URL distinta de `core-reservas-demo.vercel.app`, en el proyecto de la API cambia
`DASHBOARD_ORIGIN` y `PORTAL_BASE_URL` por la URL real de la web y haz **Redeploy**.

### 8. Comprobar

- Web del negocio: `https://<web>/estudio-olivo`. Reserva una cita: el paso 4 enseña el enlace para verla, cambiarla
  o cancelarla.
- Panel: `https://<web>/login` con negocio `estudio-olivo`, email `lucia@estudio-olivo.example` y la contraseña de
  `DEMO_OPERATOR_PASSWORD`.
- Cambiar la contraseña desde Ajustes > Mi cuenta debe responder que las cuentas de demostración no pueden hacerlo.

## Si algo falla

- **La API no arranca** (Vercel > proyecto API > **Logs**): un `FATAL` nombra la regla que falla (secreto corto, de
  ejemplo, etc.), nunca el valor.
- **`Cannot find module '@core-reservas/types'` o `.prisma/client`**: revisa que **Include files outside the root
  directory in the Build Step** esté activado (Settings > Build and Deployment) y que el log de instalación ejecute
  `prisma generate` (lo lanza el `postinstall` de la raíz).
- **`Cannot find module '/var/task/node_modules/@core-reservas/types/...'`**: el paquete de tipos se publica compilado en
  `packages/types/dist` (lo genera el `postinstall` de la raíz). Si el log de instalación no muestra
  `tsc -p tsconfig.build.json`, el `postinstall` no se ha ejecutado.
- **`Invalid export found in module ".../apps/api/src/app.js"`**: Vercel ha elegido mal el archivo de arranque. La
  entrada es `apps/api/server.ts`, que carga `src/server.ts`; comprueba que existe en la rama desplegada.
- **El login da error de red**: `API_ORIGIN` de la web mal puesto o sin redeploy después de cambiarlo.
- **La primera carga tarda 1-2 s**: Neon se despierta tras 5 minutos sin uso. Es normal.

## Límites de los planes gratuitos

- Neon Free: 1 GB por proyecto y 100 horas de cómputo al mes; la demo con Estudio Olivo ocupa bastante menos.
- Vercel Hobby: solo para uso personal y no comercial. Si Core Reservas pasa a tener clientes de pago, hay que pasar a
  un plan de pago o a otro proveedor.
- GitHub Actions: el reinicio nocturno gasta unos pocos minutos al día de los gratuitos del repositorio privado.
