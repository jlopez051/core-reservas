# 12a — M1 Red de seguridad: scripts de prueba, typecheck, verify y CI (preparado)

Fecha 2026-09-21, HEAD `fdc9379` (sin commit de este trabajo). Tarea del tracker: `hito12-m1-ci-test-scripts`.
Aprobación del founder (acotada): editar `package.json` SOLO en `scripts`. Dependencias, lockfile, auth, migraciones y endpoints: intactos.

## 1. Resumen

- `npm test` (raíz): ejecuta los 62 tests `node:test` con `tsx`, descubiertos por glob; los tests futuros (M2) entran sin editar el script.
- `npm run typecheck`: `tsc --noEmit` en api y web.
- `npm run verify`: typecheck + lint:server + lint:client + test + build:server + build:client, falla en el primer error.
- `.github/workflows/ci.yml`: preparado, **NO PROBADO** (no hay remoto de git; nunca se ha ejecutado).

## 2. Cambios

| Archivo | Cambio |
|---|---|
| `package.json` (raíz, solo `scripts`) | `test`, `typecheck`, `verify` |
| `apps/api/package.json` (solo `scripts`) | `typecheck`: `tsc --noEmit -p tsconfig.json` |
| `apps/web/package.json` (solo `scripts`) | `typecheck`: `next typegen && tsc --noEmit` |
| `.github/workflows/ci.yml` (nuevo) | checkout, Node 24, `npm ci`, `prisma:generate`, `npm run verify`; sin Postgres |
| `apps/api/CLAUDE.md`, `apps/web/CLAUDE.md`, `docs/architecture.md` | comandos documentados; corrección del texto "ningún proxy" |

Script `test`: `tsx --tsconfig apps/web/tsconfig.json --test "apps/**/*.test.ts" "packages/**/*.test.ts"`.

## 3. Decisiones

1. **Una sola ejecución, con `--tsconfig apps/web/tsconfig.json` para todo.** Resuelve el fallo `Cannot find module '@/types/public'` de web. Para los tests de api es inocuo hoy (imports relativos, verificado: pasan los 62). Si M2 añade tests de api que necesiten alias propios, habrá que separar `test:api`/`test:web`.
2. **Glob de Node, no `find`/`git ls-files`**: multiplataforma y sin depender de que el archivo esté versionado. Node excluye `node_modules` con `**` (verificado con un `x.test.ts` señuelo en `apps/web/node_modules/`: no se ejecutó, total siguió en 62). `.next` tampoco entra (señuelo en `apps/web/.next/`: idem). `dist/` solo contiene `.test.js`/`.test.d.ts`, que no casan con `*.test.ts`. Los señuelos se borraron.
3. **`typecheck` de web lleva `next typegen` delante.** Hallazgo: en un clon limpio (sin `.next` ni `next-env.d.ts`, simulado moviéndolos) `tsc --noEmit` a secas falla con `app/layout.tsx(20,50): error TS2304: Cannot find name 'LayoutProps'` porque esos tipos globales los genera Next. Con `next typegen` (subcomando confirmado en `next typegen --help`, Next 16.3.5) el mismo escenario da exit 0. Sin esto, el CI habría fallado en su primer paso real.
4. **Node 24 en CI**: el repo no declara `engines`. 24 es lo verificado localmente (v24.21.0). Fijar `engines` es del ítem 6 de `11a` (requiere tocar `package.json` fuera de `scripts`: no autorizado aquí).
5. **`prisma generate` en CI sin `DATABASE_URL`**: funciona localmente con `env -u DATABASE_URL` (aunque existe un `.env` en el repo, que Prisma podría haber leído: no se ha probado en un entorno realmente sin `.env`).
6. **Documentación "ningún proxy" corregida** en `apps/api/CLAUDE.md` y `docs/architecture.md` (solo texto). El comentario homólogo en `apps/api/src/app.ts:52-57` es código: NO se tocó; queda incoherente con la doc hasta M3. Los hitos históricos (`08b`) no se reescriben.

## 4. Verificación (salida real)

`npm test` (mismo resultado en las tres zonas horarias):

```
TZ=UTC                 ℹ tests 62  ℹ suites 0  ℹ pass 62  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
TZ=Europe/Madrid       ℹ tests 62  ℹ suites 0  ℹ pass 62  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
TZ=America/Los_Angeles ℹ tests 62  ℹ suites 0  ℹ pass 62  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
```

`npm run verify` completo: **exit 0**. Etapas en orden: typecheck api (`tsc --noEmit -p tsconfig.json`), typecheck web (`next typegen` → `✓ Types generated successfully`, `tsc --noEmit`), `eslint src`, `eslint`, `ℹ tests 62 / pass 62 / fail 0`, `tsc -p tsconfig.json`, `next build` (`✓ Compiled successfully`, 10/10 páginas estáticas, rutas `/`, `/[slug]`, `/clients`, `/login`, `/resources`, `/services`, `/settings`, `/team`, `Proxy (Middleware)`).

Fallos forzados (ambos revertidos):

- Test roto (`assert.equal(1, 2)` añadido a `business-hours.rules.test.ts`): `verify` **exit 1**; `✖ TEMP_FORCED_FAILURE`, `ℹ tests 63 / pass 62 / fail 1`; **no llegó a `build:server` ni `build:client`** (se detiene en `test`).
- Tipo roto (`const x: number = "..."` añadido a `apps/api/src/app.ts`): `verify` **exit 2**; `src/app.ts(97,7): error TS2322: Type 'string' is not assignable to type 'number'.`; se detiene en `typecheck`, sin lint ni build.
- Revertidos desde copia; `git diff --stat` de ambos archivos vacío.

Comprobaciones finales:

- `git diff -- package-lock.json | wc -c` → `0`.
- `git diff -U0` de los 3 `package.json`: solo líneas dentro de `scripts` (`test`, `typecheck` x3, `verify`, y la coma añadida tras `"lint": "eslint"` en web).
- `git diff --stat`:

```
 apps/api/CLAUDE.md    | 27 +++++++++++++++++++++++++++
 apps/api/package.json |  1 +
 apps/web/CLAUDE.md    | 16 ++++++++++++++++
 apps/web/package.json |  3 ++-
 docs/architecture.md  | 20 ++++++++++++++++++--
 package.json          |  3 +++
 6 files changed, 67 insertions(+), 3 deletions(-)
```

  Archivos nuevos (no aparecen en `git diff`): `.github/workflows/ci.yml`, `docs/hitos/12a_m1_ci_test_scripts.md`. La constitución raíz `CLAUDE.md` no se tocó.
- No había servidor en :3000/:4000 (`lsof` vacío). `next build` reescribió `apps/web/.next` (ignorado por git); `.next` y `next-env.d.ts` se movieron y restauraron durante la simulación de clon limpio.

## 5. No verificado / pendientes

- **CI no probado**: sin remoto; sintaxis del workflow, versiones `actions/checkout@v4`/`actions/setup-node@v4`, `cache: npm` y `npm ci` en runner limpio no se han ejecutado. Con `allowScripts` en `package.json` y npm 11.19.0 local, el comportamiento de `npm ci` en el runner es incierto (N).
- Clon limpio real (nuevo directorio + `npm ci`) no probado; solo se simuló quitando `.next` y `next-env.d.ts` para `typecheck` web. `lint:client`, `build:server` y `next build` desde clon limpio: no probados.
- Sin Node <24 (CI usa 24; F-8 de `11a` advierte de Node <22.18).
- `apps/api/src/app.ts` conserva el comentario "ningún proxy" (S-1 sin resolver; M3).
- Cobertura: los 62 tests son funciones puras; siguen sin haber pruebas de servicios, repositorios, auth ni aislamiento entre tenants (M2; requerirá Postgres en CI).
- `build:server` compila también los `*.test.ts` de `apps/api/src` hacia `dist/` (comportamiento previo, no cambiado).
- Nada de esto está commiteado ni con `git add`.
