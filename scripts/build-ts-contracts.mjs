/**
 * Generates public TypeScript input contracts for the rebuilt TS tasks from
 * their private reference signatures. Only parameter names, optional flags and
 * type shapes are written to services/execution/rebuilt/ts-contracts.json.
 * No reference implementation or hidden test data is copied.
 */
import fs from "node:fs";
import ts from "typescript";

const refs = JSON.parse(fs.readFileSync("qa/references/rebuilt-curriculum.json", "utf8")).tasks;
const specs = JSON.parse(fs.readFileSync("services/execution/rebuilt/specs.json", "utf8"));
const tracks = JSON.parse(fs.readFileSync("packages/curriculum/v2/data/tracks.json", "utf8"));
const tsTrack = tracks.find((item) => item.id === "TS");

const compilerOptions = {
  strict: true,
  noEmit: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
  skipLibCheck: true,
};

const sourceFiles = [];
for (const [id, ref] of Object.entries(refs)) {
  if (!id.startsWith("TS-")) continue;
  sourceFiles.push({ id, fileName: `${id}.ts`, source: ref.code });
}

const host = ts.createCompilerHost(compilerOptions);
const originalGetSourceFile = host.getSourceFile.bind(host);
const originalFileExists = host.fileExists.bind(host);
const originalReadFile = host.readFile.bind(host);
const fileMap = new Map(sourceFiles.map((item) => [item.fileName, item.source]));
host.getSourceFile = (fileName, languageVersion, onError, create) => {
  if (fileMap.has(fileName)) return ts.createSourceFile(fileName, fileMap.get(fileName), languageVersion, true, ts.ScriptKind.TS);
  return originalGetSourceFile(fileName, languageVersion, onError, create);
};
host.fileExists = (fileName) => fileMap.has(fileName) || originalFileExists(fileName);
host.readFile = (fileName) => fileMap.get(fileName) ?? originalReadFile(fileName);
host.writeFile = () => undefined;

const program = ts.createProgram(sourceFiles.map((item) => item.fileName), compilerOptions, host);
const checker = program.getTypeChecker();

function describe(type, depth = 0, seen = new Set()) {
  if (depth > 6) return { kind: "any" };
  if (seen.has(type)) return { kind: "any" };
  const flags = type.flags;
  if (flags & ts.TypeFlags.Any) return { kind: "any" };
  if (flags & ts.TypeFlags.Unknown) return { kind: "any" };
  if (flags & ts.TypeFlags.Never) return { kind: "any" };
  if (flags & ts.TypeFlags.TypeParameter) return { kind: "any" };
  if (flags & ts.TypeFlags.String) return { kind: "string" };
  if (flags & ts.TypeFlags.Number) return { kind: "number" };
  if (flags & ts.TypeFlags.Boolean) return { kind: "boolean" };
  if (flags & ts.TypeFlags.Null) return { kind: "null" };
  if (flags & ts.TypeFlags.Undefined) return { kind: "undefined" };
  if (flags & ts.TypeFlags.Void) return { kind: "undefined" };
  if (flags & ts.TypeFlags.StringLiteral) return { kind: "literal", value: type.value };
  if (flags & ts.TypeFlags.NumberLiteral) return { kind: "literal", value: type.value };
  if (flags & ts.TypeFlags.BooleanLiteral) return { kind: "literal", value: type.intrinsicName === "true" };
  if (type.isUnion()) {
    const options = [];
    for (const option of type.types) {
      if (option.flags & ts.TypeFlags.Undefined) continue;
      options.push(describe(option, depth + 1, new Set(seen)));
    }
    const unique = [];
    for (const option of options) {
      const key = JSON.stringify(option);
      if (!unique.some((item) => JSON.stringify(item) === key)) unique.push(option);
    }
    return unique.length === 1 ? unique[0] : { kind: "union", options: unique };
  }
  if (type.isIntersection()) {
    const merged = { kind: "object", props: [], allowsExtra: false };
    for (const part of type.types) {
      const d = describe(part, depth + 1, new Set(seen));
      if (d.kind === "object") {
        merged.props.push(...d.props);
        merged.allowsExtra = merged.allowsExtra || d.allowsExtra;
      } else {
        return { kind: "any" };
      }
    }
    return merged;
  }
  if (flags & ts.TypeFlags.Object) {
    seen.add(type);
    try {
      if (checker.isTupleType(type)) {
        const args = type.typeArguments ?? [];
        return { kind: "tuple", items: args.map((item) => describe(item, depth + 1, new Set(seen))) };
      }
      if (checker.isArrayType(type)) {
        const index = checker.getIndexTypeOfType(type, ts.IndexKind.Number);
        return { kind: "array", item: index ? describe(index, depth + 1, new Set(seen)) : { kind: "any" } };
      }
      if (type.getCallSignatures().length > 0) return { kind: "any" };
      const props = type.getProperties();
      const stringIndex = checker.getIndexTypeOfType(type, ts.IndexKind.String);
      if (props.length > 0) {
        const anchor = props[0];
        const out = [];
        for (const prop of props) {
          const decl = prop.valueDeclaration ?? prop.declarations?.[0] ?? anchor.valueDeclaration;
          const propType = decl ? checker.getTypeOfSymbolAtLocation(prop, decl) : checker.getAnyType();
          out.push({
            name: prop.name,
            optional: Boolean(prop.flags & ts.SymbolFlags.Optional),
            type: describe(propType, depth + 1, new Set(seen)),
          });
        }
        return { kind: "object", props: out, allowsExtra: Boolean(stringIndex) };
      }
      if (stringIndex) return { kind: "record", value: describe(stringIndex, depth + 1, new Set(seen)) };
      return { kind: "any" };
    } finally {
      seen.delete(type);
    }
  }
  return { kind: "any" };
}

const contracts = {};
for (const item of sourceFiles) {
  const sf = program.getSourceFile(item.fileName);
  if (!sf) continue;
  const exportName = specs[item.id]?.exportName;
  let fnNode = null;
  ts.forEachChild(sf, (node) => {
    if (ts.isFunctionDeclaration(node) && node.name && node.name.text === exportName) fnNode = node;
  });
  if (!fnNode) {
    console.error("Missing exported function for", item.id, exportName);
    process.exitCode = 1;
    continue;
  }
  const params = fnNode.parameters.map((param) => {
    const name = ts.isIdentifier(param.name) ? param.name.text : param.name.getText(sf);
    const type = checker.getTypeAtLocation(param);
    return {
      name,
      optional: Boolean(param.questionToken || param.initializer),
      type: describe(type),
    };
  });
  const task = tsTrack?.tasks.find((entry) => entry.id === item.id);
  const zeroArgsAsEmptyString = Boolean(
    task?.checks?.some((check) => new RegExp(`^${exportName}\\s*\\(\\s*\\)$`).test(String(check.input).trim())),
  );
  contracts[item.id] = { exportName, params, zeroArgsAsEmptyString };
}

const outPath = "services/execution/rebuilt/ts-contracts.json";
fs.writeFileSync(outPath, JSON.stringify(contracts, null, 2));
console.log(`Wrote ${Object.keys(contracts).length} TS input contracts to ${outPath}`);
