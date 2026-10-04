# Negocio de demostración: Estudio Olivo

Negocio ficticio para enseñar el producto con datos creíbles: una peluquería y centro de estética en Russafa
(València) con seis meses de historia. Todo es inventado: el negocio, el equipo, las clientas, los datos legales y las
opiniones. Los emails de clientas son `@example.com` y los del negocio `@estudio-olivo.example` (dominios reservados,
nunca entregan correo). Los teléfonos tienen formato de móvil español pero son aleatorios.

## Cómo cargarlo

Solo contra la base local de Docker (con `DATABASE_URL` en `.env`):

```bash
docker compose up -d
npx --no-install prisma migrate deploy        # si la base local no tiene todas las migraciones
npm run seed:demo --workspace=apps/api
```

- Si `estudio-olivo` ya existe, el script no toca nada y avisa. `DEMO_RESET=1` borra **solo** ese negocio y lo
  vuelve a generar con las fechas de hoy (la historia siempre termina el día en que se ejecuta).
- `DEMO_PHOTOS=off` lo carga sin fotos externas (la web usa su diseño sin fotos). Por defecto usa fotos de Unsplash
  (licencia libre), definidas en un solo sitio: `apps/api/scripts/demo/demo-content.ts#DEMO_PHOTOS`.
- El script se niega a escribir en una base que no sea local salvo con `DEMO_ALLOW_REMOTE=1`, que además exige
  `DEMO_OPERATOR_PASSWORD`. No está pensado para Supabase.
- No crea migraciones, no añade dependencias y no envía emails (escribe directamente con Prisma).

## Accesos

| Quién | Rol | Email | Contraseña (solo local) |
|---|---|---|---|
| Lucía Ferrer | Administradora | `lucia@estudio-olivo.example` | `olivo-demo-2026` |
| Nerea Soler | Personal | `nerea@estudio-olivo.example` | `olivo-demo-2026` |

Negocio en el login: `estudio-olivo`. Web pública: `http://localhost:3000/estudio-olivo`.

## Qué incluye

- **Equipo:** Lucía (fundadora y colorista), Marcos (estilista y barbero), Nerea (estilista), Irene (esteticista), cada
  una con su horario, y una cabina de tratamientos (espacio). Ausencias: vacaciones de Nerea en julio y de Irene en
  septiembre, dos días de Marcos en junio, una revisión de la cabina y una formación de Lucía dentro de 16 días.
- **Servicios:** 13, de 15 a 150 minutos y de 12 € a 115 €, con descripción, asignados a quien los hace. Corte y
  peinado y color de raíz subieron de precio el 1 de septiembre (las reservas anteriores guardan el precio antiguo).
- **Productos:** 8, con ventas ligadas a citas (sobre todo tras servicios caros), ventas de mostrador sin cliente y
  alguna anulada.
- **Historia:** 183 días hasta hoy y 21 días de agenda futura. Unas 4.000 reservas y unas 950 clientas (600 ya lo
  eran antes de la historia). Más demanda en mayo, junio y septiembre, menos en julio, cierre del 10 al 23 de agosto;
  viernes y sábados llenos; picos a media mañana y después de las 17:00. Alrededor de un 6 % de cancelaciones y un
  3 % de no presentados. Cada clienta vuelve a su ritmo (de 3 a 9 semanas), casi siempre con la misma persona, y
  algunas dejan de venir.
- **CRM:** etiquetas (VIP, Novia 2026, Prefiere mañanas, Viene recomendada, Avisar si hay hueco), notas internas
  (fórmulas de color, preferencias), consentimiento de marketing en un 45 % de quienes tienen email y emails de
  confirmación registrados.
- **Ajustes:** Mood Editorial, verde oliva, fondo de la web, datos legales, cierres (vacaciones y festivos de
  València) y objetivo mensual de ingresos calculado a partir de los últimos tres meses.
- **Web pública:** todos los bloques del editor rellenos: aviso, botones de cabecera con WhatsApp y próxima hora
  libre, destacados, sobre nosotros, equipo con biografías, productos, galería, opiniones, preguntas frecuentes,
  contacto, tres páginas propias y textos de sección propios.

La segmentación del CRM muestra pocas clientas «en riesgo» o «perdidas»: esos segmentos necesitan 180 y 270 días sin
visita, y la historia es de 183 días.

## Dónde está el código

- `apps/api/scripts/seed-demo.ts`: comprobaciones, borrado del negocio anterior y escritura en la base. Valida la web,
  los cierres y los datos legales con los mismos esquemas que usa la API.
- `apps/api/scripts/demo/demo-content.ts`: textos, equipo, servicios, productos y fotos.
- `apps/api/scripts/demo/demo-history.ts`: la simulación (sin base de datos, PRNG con semilla fija).
- `apps/api/scripts/demo/demo-calendar.ts`: fechas en la zona del negocio, festivos de València y el PRNG.
