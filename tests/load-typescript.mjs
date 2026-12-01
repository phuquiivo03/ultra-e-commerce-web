import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import ts from "typescript";

// Run the pure frontend TypeScript modules in Node without a test framework dependency.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const nativeRequire = createRequire(import.meta.url);
const modules = new Map();
export function loadLocalTypeScript(relativePath) {
  const path = resolve(root, relativePath);
  if (modules.has(path)) return modules.get(path).exports;
  if (path.endsWith(".json")) return JSON.parse(readFileSync(path, "utf8"));
  const source = readFileSync(path, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: path,
  }).outputText;
  const compiledModule = { exports: {} };
  modules.set(path, compiledModule);
  const require = (specifier) => {
    if (!specifier.startsWith(".") && !specifier.startsWith("@/"))
      return nativeRequire(specifier);
    const base = specifier.startsWith("@/")
      ? resolve(root, "src", specifier.slice(2))
      : resolve(dirname(path), specifier);
    const target = [base, `${base}.ts`, `${base}.json`].find(path=>existsSync(path)&&statSync(path).isFile());
    if (!target) throw new Error(`Cannot resolve ${specifier} from ${path}`);
    return loadLocalTypeScript(target);
  };
  new Script(`(function(require, module, exports) {\n${compiled}\n})`, {
    filename: path,
  }).runInThisContext()(require, compiledModule, compiledModule.exports);
  return compiledModule.exports;
}
