/**
 * Entrada de la API en Vercel.
 *
 * Vercel busca el arranque de una app Express en `app`, `index`, `server` y luego `src/app`, `src/index`,
 * `src/server`, y solo acepta un archivo que importe `express`. Sin este archivo elegía `src/app.ts`, que exporta
 * `createApp` (no la app), y fallaba con "Invalid export found". Aquí se arranca lo mismo que en local y en Docker:
 * `src/server.ts`, con sus comprobaciones de seguridad y `app.listen` (patrón que Vercel admite).
 */
import "express";
import "./src/server";
