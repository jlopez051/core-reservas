/**
 * Se ejecuta tras `npm install` en la raíz del monorepo (también en Vercel, CI y Docker).
 *
 * 1. `prisma generate`, si Prisma está instalado. La web no usa el cliente de Prisma, y en Vercel su instalación
 *    puede no dejar el ejecutable `prisma` en el PATH ("prisma: command not found"), así que se invoca por ruta y,
 *    si el paquete no está, se avisa y se sigue.
 * 2. Compila `packages/types` a `dist/` (lo necesitan la API y la web en tiempo de ejecución). Esto sí es obligatorio.
 *
 * Los binarios se localizan con `require.resolve`, no con el PATH.
 */
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(root, "package.json"));

function resolveFile(specifier) {
  try {
    return require.resolve(specifier);
  } catch {
    return null;
  }
}

function run(label, args) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`[postinstall] ${label} falló (código ${result.status ?? "desconocido"}).`);
    process.exit(result.status ?? 1);
  }
}

const prismaCli = resolveFile("prisma/build/index.js");
if (prismaCli === null) {
  console.warn("[postinstall] Prisma no está instalado: se omite prisma generate (la web no lo necesita).");
} else {
  run("prisma generate", [prismaCli, "generate"]);
}

const tscCli = resolveFile("typescript/bin/tsc");
if (tscCli === null) {
  console.error("[postinstall] TypeScript no está instalado: no se puede compilar packages/types.");
  process.exit(1);
}
run("build de packages/types", [tscCli, "-p", "packages/types/tsconfig.build.json"]);
