# Core Reservas

Plataforma SaaS multi-inquilino de reservas para pymes de servicios (peluquerías, centros de estética, consultas, estudios). Cada negocio tiene su panel de gestión y su propia web pública con reserva online, con su marca, sus colores y sus textos.

> Nombre provisional. Proyecto en desarrollo, sin clientes en producción todavía.

**Demo:** <https://core-reservas-m9ga.vercel.app/estudio-olivo>, con un negocio ficticio (Estudio Olivo) que tiene seis meses de historia. Los datos se regeneran cada noche.

- Web pública y reserva: <https://core-reservas-m9ga.vercel.app/estudio-olivo>
- Panel: <https://core-reservas-m9ga.vercel.app/login>. Negocio `estudio-olivo`, email `lucia@estudio-olivo.example`. La contraseña se facilita aparte.

![Web pública de un negocio](docs/img/web-negocio.png)

## Qué hace

**Para el negocio (panel)**
- Agenda diaria y calendario, con confirmar, completar, cancelar, no presentado y cambio de hora.
- Recursos (personal y salas) con horario propio, ausencias y servicios que hace cada uno.
- Servicios y productos con ficha propia. Las ventas de productos pueden ir ligadas a una cita.
- CRM: ficha de cliente con historial y análisis, segmentos, etiquetas, notas, consentimientos y supresión RGPD, exportación CSV.
- Finanzas: previsión del mes, objetivo mensual, ocupación por día y por recurso, mapa de demanda por hora, evolución de ingresos y productos.
- Editor de la web del negocio: dos estilos visuales (Moods), colores, tipografías, secciones, páginas propias, galería, cierres y vacaciones.
- Equipo con roles (administrador y personal) y alta de negocio guiada.

**Para el cliente final (web pública en `/{negocio}`)**
- Landing del negocio con servicios, equipo, productos, opiniones, horario y contacto.
- Reserva en 4 pasos con disponibilidad real.
- Enlace privado para ver, cambiar de hora o cancelar la reserva.
- Avisos por email (confirmación y recordatorio 24 h antes) y por WhatsApp (Cloud API de Meta) con consentimiento explícito.

| Panel: agenda | CRM: ficha de cliente | Finanzas |
|---|---|---|
| ![Agenda](docs/img/panel-agenda.png) | ![CRM](docs/img/crm-ficha.png) | ![Finanzas](docs/img/finanzas.png) |

## Stack

| Capa | Tecnología |
|---|---|
| Web | Next.js 16 (App Router, Server Components), React, Tailwind CSS v4, shadcn/ui |
| API | Node.js, Express 5, TypeScript estricto |
| Datos | PostgreSQL, Prisma 6 |
| Tipos compartidos | Paquete `@core-reservas/types` (npm workspaces) |
| Email | Resend |
| WhatsApp | Cloud API de Meta, con cola de envío y límite por minuto |
| CI | GitHub Actions: typecheck, lint, tests y build en cada push |

## Arquitectura

Monorepo con npm workspaces:

```
apps/
  web/        Next.js: panel del negocio y web pública de cada negocio
  api/        Express: controllers -> services -> repositories (Clean Architecture)
packages/
  types/      Tipos y DTOs compartidos entre web y API
prisma/       Esquema (14 modelos) y migraciones
docs/         Arquitectura y documentación por hito
```

- **Multi-inquilino:** cada consulta se filtra por `Tenant`. Las entidades son genéricas (`Tenant`, `User`, `Resource`, `Service`, `Booking`, `Product`) para que el mismo producto sirva a cualquier tipo de negocio.
- **Capas:** los controllers solo traducen HTTP, la lógica vive en services (funciones puras siempre que se puede, para poder probarlas sin base de datos) y solo los repositories hablan con Prisma.
- **Seguridad:** sesión por cookie httpOnly con JWT revocable, contraseñas con hash, cabeceras de seguridad, límite de peticiones en los endpoints públicos, enlaces de reserva firmados y arranque bloqueado en producción si falta un secreto o es débil. Los logs nunca registran teléfonos ni nombres completos.
- **Marca blanca:** colores, logo, textos y estilo de cada negocio se guardan en su configuración. No hay estilos fijos por negocio en el código.

Más detalle en [`docs/architecture.md`](docs/architecture.md). Las reglas de desarrollo del proyecto están en [`CLAUDE.md`](CLAUDE.md).

## Arrancarlo en local

Requisitos: Node 24 y Docker.

```bash
git clone https://github.com/jlopez051/core-reservas.git
cd core-reservas
npm install
cp .env.example .env                              # valores de desarrollo local, listos para usar

docker compose up -d                              # Postgres en localhost:5432
npx --no-install prisma migrate deploy            # crea las tablas
npm run seed:demo --workspace=apps/api            # negocio de ejemplo "Estudio Olivo" con 6 meses de historia

npm run dev:server                                # API en http://localhost:4000
npm run dev:client                                # (otra terminal) web en http://localhost:3000
```

Después:
- Web pública del negocio de ejemplo: <http://localhost:3000/estudio-olivo>
- Panel: <http://localhost:3000/login>, negocio `estudio-olivo`, email `lucia@estudio-olivo.example`, contraseña `olivo-demo-2026`.

Sin claves de Resend ni de Meta todo funciona igual: los emails y los WhatsApp simplemente no se envían. Detalle del negocio de ejemplo en [`docs/demo.md`](docs/demo.md).

## Tests y calidad

```bash
npm test             # tests unitarios (93 archivos, runner nativo de Node con tsx)
npm run verify       # typecheck + lint + tests + build de API y web (lo mismo que ejecuta el CI)
```

## Estado

Hecho: todo lo descrito arriba. Pendiente: despliegue de producción, dominio propio por negocio y bot conversacional de WhatsApp.

## Autor

Juan López Cantavella
