# Hito 14a — Topología de despliegue para el piloto (memo del CTO)

**Alcance:** documento de solo lectura. No dispara ningún gate, no autoriza compra ni
instalación de nada. Responde al encargo del founder: 2-3 opciones reales de despliegue
para el piloto, con coste, complejidad y el valor correcto de `TRUST_PROXY` en cada una.

**Verificado contra el código real en HEAD `427e395`** (no asumido):

- `docker-compose.yml` solo levanta `db` (`postgres:16`). **No existe `Dockerfile` para
  `apps/api` ni `apps/web`** — cualquier opción de abajo que use contenedores requiere
  escribirlos antes; no es trabajo de un fin de semana trivial pero tampoco es una
  migración de arquitectura (Next tiene modo standalone documentado, Express es un único
  `node dist/server.js`).
- `apps/api/src/app.ts:80` fija `trust proxy` desde `TRUST_PROXY` (parseado en
  `apps/api/src/config/security-config.ts#parseTrustProxy`): sin definir → `false` (seguro,
  pero todo cliente detrás del rewrite comparte una sola clave de rate limit); un entero
  `1..5` → confía en esos saltos de `X-Forwarded-For`. `true` y listas de IP se rechazan
  a propósito.
- **Medido en el propio código** (comentario de `app.ts:56-60`, Next 16.3.5, `next dev` y
  `next start`): el *rewrite* de `apps/web/next.config.ts` (`/api/:path*` → `API_ORIGIN`)
  **no añade `X-Forwarded-For`** y deja pasar sin tocar el que traiga el cliente. Eso
  significa dos cosas que cualquier topología debe respetar:
  1. Si `apps/api` es alcanzable directamente desde Internet (sin firewall/red privada),
     `TRUST_PROXY=1` es **inseguro**: cualquiera puede mandar su propio
     `X-Forwarded-For` y obtener una clave de rate-limit nueva en cada petición
     (evasión total de los límites del Hito 12).
  2. Si `apps/web` y `apps/api` viven en proveedores distintos, ese *rewrite* deja de ser
     una llamada interna y pasa a ser una petición servidor-a-servidor **pública**, y la
     IP real del cliente se pierde en ese salto salvo que algo la reenvíe explícitamente
     — y hoy nada en este código lo hace.
- **Los limitadores (`apps/api/src/utils/sliding-window-limiter.ts`) son en memoria, por
  proceso** — el mismo módulo alimenta tanto el rate-limit del portal público
  (`middleware/public-booking-rate-limit.ts`) como el de intentos de login
  (`middleware/login-rate-limit.ts`, `docs/hitos/12b_m2_prepilot_hardening.md`). Con más
  de una instancia de `apps/api` viva a la vez (múltiples procesos, contenedores o
  autoscaling), el límite efectivo pasa a ser `max × instancias` y cada instancia solo ve
  una fracción del tráfico de un mismo cliente. Esto **no se arregla con ninguna opción de
  topología**: hace falta un almacén compartido (Redis u otro), que es trabajo de código
  nuevo, fuera del alcance de este documento y sin gate abierto todavía.
- `PORT` de `apps/api` (default `4000`), `apps/web` corre en el puerto de Next (default
  `3000`, `next start`). `API_ORIGIN` se evalúa en `next build`, no en `next start`: un
  cambio de dónde vive `apps/api` exige reconstruir `apps/web`, no solo reiniciarlo.
- Hallazgo M6-2 (`docs/hitos/13a_appsec_review_consolidada.md`): mientras no exista un
  proxy de borde real, el cupo sostenido del rate-limit del portal (20 peticiones/24h) se
  comparte entre TODOS los clientes servidos por esa instancia de `apps/web` — riesgo ya
  aceptado como de bajo impacto cuando el portal solo ofrecía "hoy", pero el propio hallazgo
  advierte que sube de probabilidad con el selector de fechas del Hito 13 M6, ya en
  producción.

---

## 1. Tres opciones

### Opción A — Un único VPS con proxy de borde (nginx o Caddy) delante de ambos servicios

Un solo servidor (DigitalOcean/Hetzner/Linode droplet o equivalente) ejecuta: proxy de
borde (Caddy o nginx+certbot) en los puertos 80/443, `apps/web` (`next start`) y `apps/api`
(`node dist/server.js`) como procesos supervisados (systemd o pm2) escuchando SOLO en
`127.0.0.1` o una interfaz privada, nunca en una IP pública. Postgres puede vivir en el
mismo VPS (vía el `docker-compose.yml` ya existente, atado a `127.0.0.1`) o en un servicio
gestionado aparte.

- **Coste aproximado/mes:** 10-25 USD de VPS (2 vCPU / 2-4 GB RAM cubre de sobra el tráfico
  de un piloto) + 0 USD si Postgres es self-hosted en el mismo VPS, o +15-25 USD si se usa
  Postgres gestionado (recomendado — ver más abajo). Total realista: **10-50 USD/mes**.
- **Complejidad operativa:** MEDIA. Hay que escribir los dos `Dockerfile`s (o configurar
  `pm2`/systemd directamente sobre Node, sin contenedores), configurar el proxy de borde
  (Caddy es más simple: TLS automático con un `Caddyfile` de pocas líneas; nginx +
  certbot es más manual), abrir el firewall del proveedor para exponer SOLO 80/443, y
  automatizar backups de Postgres si es self-hosted (`pg_dump` por cron, o volúmenes
  snapshot del proveedor).
- **`TRUST_PROXY` correcto: `1`.** La cadena real es exactamente la que el comentario de
  `app.ts` describe como el caso ideal: `cliente → Caddy/nginx (añade X-Forwarded-For real)
  → apps/web (rewrite, no toca la cabecera) → apps/api`. Un solo salto de proxy que SÍ
  añade la IP real cuenta como `1`. **Requisitos duros para que sea correcto:**
  - El proxy de borde debe configurarse explícitamente para fijar/sobreescribir
    `X-Forwarded-For` con la IP real del socket (Caddy y nginx lo hacen por defecto si no
    se toca esa cabecera entrante, pero conviene verificarlo con una petición real antes
    del piloto, no asumirlo).
  - El puerto de `apps/api` (4000) **no debe tener una regla de firewall que lo exponga
    a Internet** — solo el proxy de borde debe poder alcanzarlo (localhost o red
    privada). Esta opción es la única de las tres donde ese requisito está 100% bajo
    control de un solo despliegue y un solo firewall.
- Al ser una sola instancia por construcción (no hay autoscaling en un VPS único), los
  limitadores en memoria funcionan exactamente como fueron diseñados — es la única de las
  tres opciones donde esa limitación conocida no se agrava por la topología en sí.

### Opción B — PaaS con servicios gestionados (tipo Render, Railway o Fly.io)

`apps/web` y `apps/api` como dos servicios web separados del mismo proveedor, más un
add-on de Postgres gestionado. TLS, certificados y el proxy de borde los da la
plataforma.

- **Coste aproximado/mes:** los planes gratuitos de estos proveedores no son fiables para
  un piloto real (duermen tras inactividad, o no ofrecen disco/red persistente
  aceptable) — hay que presupuestar el primer nivel de pago para cada servicio. Rango
  realista para dos servicios web pequeños + Postgres gestionado pequeño: **25-70
  USD/mes**, variable por proveedor y por si se paga el Postgres gestionado del mismo
  proveedor o uno externo (Neon, Supabase).
- **Complejidad operativa:** BAJA-MEDIA. Sigue haciendo falta un `Dockerfile` por app (o
  el buildpack del proveedor, que en general sabe construir Next/Node sin Dockerfile,
  pero conviene verificarlo contra la versión exacta de Next 16 antes de decidir). No hay
  que administrar el sistema operativo, TLS ni el proxy — la plataforma lo gestiona.
  Backups de Postgres gestionado suelen venir incluidos, pero **su retención y frecuencia
  exacta varían por plan y hay que confirmarlas, no asumirlas**.
- **`TRUST_PROXY`: no hay un valor único seguro que se pueda dar sin verificar el
  proveedor concreto.** Estas plataformas sí ponen su propio edge/load balancer delante
  de cada servicio (así que, a diferencia de la Opción C, `apps/api` normalmente NO es
  alcanzable en un puerto público fuera de la URL que la plataforma asigna), pero el
  número de saltos de proxy internos que anteponen antes de que la petición llegue al
  contenedor **varía por proveedor y no está documentado de forma estable** — puede ser 1
  o 2. **Antes del piloto hay que medirlo con una petición real** (un endpoint temporal
  que devuelva `req.ip` y las cabeceras crudas, o revisar los logs de acceso de la
  plataforma) y fijar `TRUST_PROXY` al número de saltos medido, nunca a una suposición.
  Con un valor mal fijado (demasiado bajo) el síntoma es el mismo S-1 de siempre (cupo
  compartido); con un valor demasiado alto, un cliente podría inyectar entradas propias
  en `X-Forwarded-For` que el proxy de la plataforma antepone y acabar controlando su
  propia clave — por eso `security-config.ts` limita el máximo a 5 y por eso este dato no
  se debe adivinar.
- **Restricción dura que hay que fijar a mano:** estas plataformas ofrecen autoscaling con
  un clic. `apps/api` debe quedar pinneado a **una sola instancia, sin autoscaling**,
  mientras los limitadores sigan en memoria — de lo contrario el límite efectivo del
  Hito 12 se relaja silenciosamente sin que ningún test lo detecte.

### Opción C — Split: Vercel para `apps/web`, host separado para `apps/api` (+ Postgres gestionado)

`apps/web` desplegado en Vercel (el proveedor "nativo" de Next.js); `apps/api` en un VPS o
PaaS aparte; Postgres gestionado (Neon, Supabase, RDS...) accesible desde ese host.

- **Coste aproximado/mes:** Vercel Hobby no está pensado para uso comercial de forma
  fiable (límites de uso y términos de servicio); un plan Pro ronda 20 USD/mes por
  asiento. Sumando `apps/api` (10-25 USD VPS o equivalente PaaS) y Postgres gestionado
  (15-25 USD), el total realista es **40-75 USD/mes** — parecido o algo más caro que la
  Opción B, sin ganar nada a cambio en este caso concreto (ver el riesgo de abajo).
- **Complejidad operativa:** ALTA — es la más compleja de las tres, no la más simple
  aunque "Vercel para Next" suene como el camino por defecto. Dos pipelines de deploy
  distintos, dos proveedores con sus propios dominios/TLS/variables de entorno, y CORS
  (`DASHBOARD_ORIGIN`) debe apuntar exactamente al dominio de Vercel.
- **`TRUST_PROXY`: no se puede dar un valor correcto hoy, y hay que decirlo con
  honestidad en vez de suavizarlo.** El razonamiento del propio `app.ts` (comentario
  Hito 12 M2) es explícito: la medición de que el *rewrite* de Next no añade
  `X-Forwarded-For` se hizo contra `next dev`/`next start` corriendo como servidor Node
  normal — **no contra el motor de *rewrites*/funciones de Vercel**, que es una capa de
  infraestructura distinta (edge network + funciones serverless) y puede comportarse de
  forma diferente respecto a qué cabeceras añade o reescribe en la petición saliente hacia
  `apps/api`. Esto no está medido en este repositorio y no debe asumirse en ningún
  sentido (ni que funciona igual, ni que está roto). Lo que SÍ es seguro de afirmar, según
  la propia guía del encargo: al ser dos proveedores distintos, el *rewrite* se convierte
  en una petición servidor-a-servidor pública, exactamente el escenario que el encargo
  pide evaluar como riesgo. **Antes de fijar cualquier `TRUST_PROXY` en esta topología
  hace falta una medición real contra un despliegue de prueba en Vercel** (mismo método
  que la Opción B: un endpoint temporal que exponga `req.ip` y las cabeceras crudas).
  Fijar `TRUST_PROXY=1` sin esa medición es exactamente el escenario que
  `security-config.ts` documenta como peligroso si resulta que `apps/api` queda
  alcanzable por otra vía o si la cabecera que llega no es la que se asume.
- **Riesgo adicional no trivial de resolver:** para que el requisito "`apps/api` no
  alcanzable salvo por esa cadena" se cumpla en un split entre proveedores, hay que
  restringir el acceso a `apps/api` a las IPs de salida de Vercel — y Vercel no
  garantiza IPs de salida estáticas en todos los planes (es una función de nivel
  Enterprise en la práctica). Sin esa restricción, `apps/api` queda expuesto
  directamente a Internet en paralelo al camino de Vercel, lo que **invalida** cualquier
  `TRUST_PROXY` distinto de `false` (cualquiera podría llamar directo y falsificar
  `X-Forwarded-For`).
- **Conclusión honesta sobre esta opción:** no es incompatible con el código en un sentido
  absoluto (el `rewrite` seguiría funcionando funcionalmente, la reserva se seguiría
  creando), pero **no se puede dar por buena para el piloto sin trabajo de verificación
  previo que hoy no existe**, y el requisito de "API no expuesta salvo por la cadena de
  proxy" es genuinamente difícil de cumplir con Vercel en el plan que un piloto normalmente
  pagaría. No es la opción recomendada.

---

## 2. Recomendación

**Opción A (VPS único con Caddy/nginx delante de ambos servicios) para el piloto.**

Razones, en orden de peso:

1. Es la única de las tres donde `TRUST_PROXY=1` se puede declarar correcto **sin
   medición adicional pendiente** — la topología es exactamente la que el propio código
   ya documenta como el caso de referencia (`app.ts:69`, `apps/api/CLAUDE.md`
   "Endurecimiento previo al piloto").
2. Es la única donde "`apps/api` no alcanzable salvo por el proxy de borde" es un
   requisito de una sola regla de firewall, no una propiedad incierta de la
   infraestructura de un tercero (Opción C) ni algo que depende del proveedor concreto
   (Opción B).
3. Al ser un único proceso `apps/api` por construcción, la limitación de los limitadores
   en memoria queda neutralizada por la topología misma — no hace falta ninguna decisión
   adicional ("no autoscalar") que alguien pueda deshacer sin darse cuenta más adelante.
4. Es la opción más barata (10-50 USD/mes) y, para el volumen de un piloto, la complejidad
   operativa real (un `Caddyfile` de pocas líneas, dos `Dockerfile`s o dos servicios
   systemd) es manejable por el mismo equipo que ya escribió los límites de tasa a mano.

La Opción B es una alternativa razonable si el equipo prefiere no administrar un sistema
operativo, **siempre que antes del piloto se mida el número real de saltos de proxy del
proveedor elegido y se fije `apps/api` a una sola instancia sin autoscaling explícitamente**
— ninguna de las dos cosas debe darse por hecha.

La Opción C se desaconseja para el piloto tal como está el código hoy: el requisito de IP
de cliente de extremo a extremo y el de "API no expuesta directamente" no están resueltos
por ningún plan de Vercel asequible para un piloto, y fijar `TRUST_PROXY` sin medir el
comportamiento real del *rewrite* de Vercel sería exactamente el tipo de configuración "el
operador cree que está protegido y no lo está" que `security-config.ts` existe para
evitar.

---

## 3. Qué exige decidir o configurar cada opción antes del piloto

Común a las tres (no repetido en cada fila):

- **Dominio y DNS:** elegir el dominio del piloto y apuntarlo al proveedor elegido.
- **Certificados TLS:** Caddy (Opción A) los automatiza; nginx (Opción A) necesita
  certbot configurado; Render/Railway/Fly (Opción B) y Vercel (Opción C) los dan
  automáticamente por dominio verificado.
- **Variables de entorno de producción reales** (nunca los valores de ejemplo de
  `.env.example`): `DATABASE_URL`, `JWT_SECRET` (≥32 caracteres, alta entropía — el
  arranque en `NODE_ENV=production` ya rechaza valores débiles,
  `assertProductionJwtSecret`), `PLATFORM_API_KEY` (**no cubierta por ninguna guardia de
  arranque** — `apps/api/CLAUDE.md` lo documenta explícitamente; hay que rotarla a mano,
  nadie lo hace por el operador), `DASHBOARD_ORIGIN` (el dominio real de `apps/web`, no
  `localhost`), `API_ORIGIN` (fijado en tiempo de build de `apps/web`, recordar
  reconstruir si cambia), `RESEND_API_KEY`/`RESEND_FROM_EMAIL` (dominio verificado en
  Resend), `PORTAL_BASE_URL`, `NODE_ENV=production`.
- **`TRUST_PROXY`:** valor específico por opción, ver sección 1 — en las tres opciones,
  fijarlo sin verificar la cadena real de proxys es peor que dejarlo sin definir.
- **Backups de Postgres:** ninguna opción los tiene hoy. Si es self-hosted (Opción A sin
  Postgres gestionado), hay que programar `pg_dump` (o snapshots del volumen) y probar
  una restauración real al menos una vez antes del piloto — un backup nunca probado no
  cuenta como backup. Si es gestionado (recomendado en las tres opciones), hay que
  confirmar la retención y frecuencia del plan contratado, no asumirla.
- **Migraciones de Prisma en producción:** ninguna opción ejecuta `prisma migrate dev`
  (requiere TTY interactivo y, según CLAUDE.md raíz, aprobación explícita del founder en
  cualquier caso); el camino de despliegue real es `prisma migrate deploy`, que debe
  añadirse al proceso de deploy elegido (script de arranque, *release command* de la PaaS,
  o paso manual documentado) — no existe hoy en ningún script del repo.
- **La limitación de los limitadores en memoria:** en las tres opciones sigue sin
  resolverse en el código. Opción A la neutraliza por construcción (una sola instancia).
  Opción B requiere fijar explícitamente "una sola instancia, sin autoscaling" como
  decisión operativa del piloto. Opción C hereda el mismo requisito de instancia única en
  el lado de `apps/api`, además de sus problemas propios de `TRUST_PROXY`. En ninguna
  opción "más tráfico del esperado" se resuelve escalando `apps/api` sin antes cambiar el
  código para usar un almacén compartido (Redis) — eso es trabajo de Developers, no una
  decisión de topología, y no está en el alcance de este documento.

Específico por opción — ver el detalle completo en la sección 1: Opción A (firewall que
bloquee el puerto 4000 al exterior, `Caddyfile`/`nginx.conf`, `Dockerfile`s o unidades
systemd); Opción B (medir el hop count real del proveedor antes de fijar `TRUST_PROXY`,
pin de instancia única); Opción C (medición pendiente del comportamiento del *rewrite* de
Vercel antes de fijar cualquier `TRUST_PROXY`, y resolver cómo restringir el acceso a
`apps/api` sin IPs de salida estáticas garantizadas).
