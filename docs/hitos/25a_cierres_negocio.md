# Hito 25a — Cierres del negocio (F7, Fase 2 de la web del negocio)

Plan: Claude Doc «Web del negocio: plan de diseño y funcionalidades», Fase 2, F7. Sin gates: sin migración (vive en
`Tenant.configJson.closures`), sin dependencias, sin endpoints públicos nuevos (dos rutas autenticadas de admin y un
campo más en el DTO público existente).

## Qué hace

- En **Ajustes > Cierres del negocio** el administrador añade periodos (primer día, último día, motivo opcional).
- **Portal de reservas:** esos días aparecen como cerrados en el selector y no ofrecen horas. Si hoy está cerrado, el
  paso 1 lo avisa como cualquier día sin horario.
- **API:** una solicitud pública para un día cerrado se rechaza con `400 OUTSIDE_BUSINESS_HOURS` (mismo copy del portal
  que el horario: «Ese horario queda fuera del horario del negocio...»). El panel puede reservar igualmente, con aviso.
- **Web del negocio:** si no hay aviso propio activo, la barra de aviso anuncia el cierre en curso («Cerrado hasta el
  26 de diciembre.») o el próximo que empiece en 21 días («Vacaciones. Cerramos del 10 al 23 de agosto.»). El estado
  «Abierto ahora / Abre mañana» y «Hoy» saltan los días cerrados.

## Decisiones

- Regla solo del portal, como el horario de apertura: el negocio puede querer atender a alguien un día cerrado.
- Mismo código de error que el horario: para el cliente ambas significan «el negocio no acepta esa hora», y evita un
  código nuevo en el embudo.
- El aviso propio gana siempre al automático.
- El DTO público solo envía cierres en curso o futuros.

## Verificación

- `npm run verify`: 736 tests en verde, typecheck, lint y build.
- API real: `PATCH` válido ordena la lista; `endsOn < startsOn` da `400`; reserva pública el 5 de octubre (cerrado)
  devuelve `400 OUTSIDE_BUSINESS_HOURS`.
- Navegador (375 y 1280 px, sin desbordamiento): barra automática «Cerramos del 5 al 6 de octubre.», selector de días con
  5 y 6 de octubre «cerrado», tarjeta de Ajustes (añadir, validar fila vacía, quitar, guardar).
