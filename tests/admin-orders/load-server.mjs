import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import ts from "typescript";
const nativeRequire = createRequire(import.meta.url);
export function loadServer(path, dependencies = {}, environment = {}) {
  const source = readFileSync(path, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const compiledModule = { exports: {} };
  const require = (name) =>
    name === "server-only" ? {} : (dependencies[name] ?? nativeRequire(name));
  new Script(`(function(require,module,exports,process){${compiled}\n})`, {
    filename: path,
  }).runInThisContext()(require, compiledModule, compiledModule.exports, {
    env: environment,
  });
  return compiledModule.exports;
}
