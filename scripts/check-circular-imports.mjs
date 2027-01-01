// Fails when any source files import each other in a circle, type-only imports included.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const aliases = { "@/": "src/", "@shared/": "shared/src/", "@backend/": "backend/src/" };

const files = Object.values(aliases)
  .map((folder) => path.join(root, folder))
  .filter((folder) => existsSync(folder))
  .flatMap((folder) =>
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
      .map((entry) => path.join(entry.parentPath, entry.name)),
  );
const known = new Set(files);

function resolveImport(from, specifier) {
  const alias = Object.keys(aliases).find((prefix) => specifier.startsWith(prefix));
  const base = alias
    ? path.join(root, aliases[alias], specifier.slice(alias.length))
    : specifier.startsWith(".")
      ? path.resolve(path.dirname(from), specifier)
      : null;
  if (!base) return null;
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((file) => known.has(file));
}

const imports = new Map(
  files.map((file) => [
    file,
    ts
      .preProcessFile(readFileSync(file, "utf8"), true, true)
      .importedFiles.map((item) => resolveImport(file, item.fileName))
      .filter(Boolean),
  ]),
);

const state = new Map();
const circles = [];
function visit(file, trail) {
  if (state.get(file) === "done") return;
  if (state.get(file) === "open") {
    circles.push([...trail.slice(trail.indexOf(file)), file]);
    return;
  }
  state.set(file, "open");
  for (const next of imports.get(file)) visit(next, [...trail, file]);
  state.set(file, "done");
}
for (const file of files) visit(file, []);

if (circles.length > 0) {
  for (const circle of circles) {
    console.error(`Circular import: ${circle.map((file) => path.relative(root, file)).join(" -> ")}`);
  }
  process.exit(1);
}
console.log(`No circular imports in ${files.length} files.`);
