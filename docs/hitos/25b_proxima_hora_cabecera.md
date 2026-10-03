# Hito 25b — Próxima hora para reservar en la cabecera (F6, versión A)

Plan: Claude Doc «Web del negocio», Fase 2, F6. Versión A (sin endpoint nuevo, sin gate). Versión B (endpoint público
que devuelva solo la primera hora) queda como mejora si el tráfico lo pide: necesitaría el gate 4.4.

## Qué hace

Con la casilla «Mostrar la próxima hora para reservar debajo de los botones» (Ajustes > Página web > Cabecera), la web
muestra bajo los botones «Próxima hora para reservar: hoy a las 17:30 / mañana a las 10:00 / el miércoles 7 a las 09:00».
Si no encuentra ninguna o falla una petición, no muestra nada. Respeta horario del negocio y de cada recurso, cierres
(Hito 25a), reservas y ausencias (lo que ya devuelve el endpoint de disponibilidad).

## Coste y límites

- Hasta 4 días con horario y 3 recursos: máximo 12 peticiones, normalmente tantas como recursos (el primer día con
  horario ya suele tener hueco). Resultado reutilizado 10 minutos por pestaña.
- Comparte el limitador por IP del endpoint de disponibilidad con el portal. En producción `TRUST_PROXY` debe estar
  bien configurado (ya era requisito).
- Usa el servicio más corto de cada recurso: la hora mostrada puede no servir para un servicio largo. Por eso el texto
  dice «para reservar» y no promete un servicio concreto.

## Verificación

- Tests puros (`next-slot.test.ts`): planificación con cierres, servicios ofrecidos y tope de recursos; primera hora
  libre entre recursos y con peticiones fallidas; textos hoy/mañana/día.
- Navegador (375 y 1280 px, sin desbordamiento): con cierre el 5 y 6 de octubre y fin de semana sin horario muestra
  «el miércoles 7 a las 09:00» con 2 peticiones; al recargar, 0 peticiones (caché).
