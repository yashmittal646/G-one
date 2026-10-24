// Regenerate src/api/schema.d.ts from the FastAPI app: `npm run gen:api` after changing backend schemas.
import { execFileSync, execSync } from "node:child_process";
import { join, resolve } from "node:path";

const backend = resolve(import.meta.dirname, "../../backend");
const python = join(backend, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
execFileSync(python, ["-m", "scripts.export_openapi"], { cwd: backend, stdio: "inherit" });
execSync("npx openapi-typescript src/api/openapi.json -o src/api/schema.d.ts", {
  cwd: resolve(import.meta.dirname, ".."),
  stdio: "inherit",
});
