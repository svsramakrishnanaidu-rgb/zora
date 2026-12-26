/**
 * Safe, non-evaluating parser for TypeScript Run Code custom input.
 *
 * Accepts a function call such as `formatTicket(Dev)` or a raw argument list.
 * Values are parsed against the task's public signature contract (strings,
 * numbers, booleans, arrays, tuples, objects, unions and records). No input is
 * ever passed to eval, new Function, JSON.parse of attacker-controlled code or
 * the TypeScript compiler. Expressions, extra tokens and unknown properties
 * are rejected with a clear validation message.
 */
import contractsJson from "./ts-contracts.json";

type ContractType =
  | { kind: "string" }
  | { kind: "number" }
  | { kind: "boolean" }
  | { kind: "null" }
  | { kind: "undefined" }
  | { kind: "any" }
  | { kind: "literal"; value: string | number | boolean }
  | { kind: "array"; item: ContractType }
  | { kind: "tuple"; items: ContractType[] }
  | {
      kind: "object";
      props: { name: string; optional: boolean; type: ContractType }[];
      allowsExtra?: boolean;
    }
  | { kind: "record"; value: ContractType }
  | { kind: "union"; options: ContractType[] };

export type TsParamContract = {
  name: string;
  optional: boolean;
  type: ContractType;
};

export type TsInputContract = {
  exportName: string;
  params: TsParamContract[];
  zeroArgsAsEmptyString?: boolean;
};

export type ParsedCustomInput =
  | { ok: true; args: unknown[]; executedInput: string; exportName: string }
  | { ok: false; error: string; exportName?: string };

const CONTRACTS = contractsJson as unknown as Record<string, TsInputContract>;

const NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const SAFE_BARE_STRING_RE = /^[^()[\]{};`"']*$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_INPUT_LENGTH = 4000;
const MAX_DEPTH = 8;

class InputError extends Error {}

function describeType(type: ContractType): string {
  switch (type.kind) {
    case "string":
      return "text";
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "undefined":
      return "undefined";
    case "any":
      return "value";
    case "literal":
      return JSON.stringify(type.value);
    case "array":
      return `array of ${describeType(type.item)}`;
    case "tuple":
      return `[${type.items.map(describeType).join(", ")}]`;
    case "object":
      return `{ ${type.props.map((prop) => `${prop.name}${prop.optional ? "?" : ""}: ${describeType(prop.type)}`).join("; ")} }`;
    case "record":
      return `object with ${describeType(type.value)} values`;
    case "union":
      return type.options.map(describeType).join(" or ");
  }
}

function unescapeQuoted(text: string, quote: '"' | "'", context: string): string {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "\\") {
      i += 1;
      if (i >= text.length) throw new InputError(`${context}: the quoted text ends with a backslash.`);
      const next = text[i];
      const simple: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "\\": "\\", '"': '"', "'": "'", "/": "/" };
      if (next in simple) out += simple[next];
      else if (next === "u") {
        const hex = text.slice(i + 1, i + 5);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new InputError(`${context}: invalid unicode escape.`);
        out += String.fromCharCode(Number.parseInt(hex, 16));
        i += 4;
      } else {
        throw new InputError(`${context}: unsupported escape sequence \\${next}.`);
      }
    } else if (ch === quote) {
      throw new InputError(`${context}: unexpected quote inside text.`);
    } else {
      out += ch;
    }
  }
  return out;
}

function parseStringToken(raw: string, context: string): string {
  const text = raw.trim();
  if (text.length === 0) throw new InputError(`${context}: empty text. Use "" for an empty string.`);
  if (text[0] === '"' || text[0] === "'") {
    const quote = text[0] as '"' | "'";
    if (text.length < 2 || text[text.length - 1] !== quote) {
      throw new InputError(`${context}: the quoted text is not closed.`);
    }
    return unescapeQuoted(text.slice(1, -1), quote, context);
  }
  if (!SAFE_BARE_STRING_RE.test(text)) {
    throw new InputError(
      `${context}: unexpected expression syntax. Use plain text, "quoted text", a number, a boolean, an array or an object.`,
    );
  }
  if (/\s/.test(text) && text !== text.trim()) {
    return text.trim();
  }
  return text;
}

function scanTopLevel(text: string, splitOnComma: boolean, context: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let depth = 0;
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "[" || ch === "{" || ch === "(") depth += 1;
    else if (ch === "]" || ch === "}" || ch === ")") {
      depth -= 1;
      if (depth < 0) throw new InputError(`${context}: an extra closing bracket was found.`);
    } else if (depth === 0 && splitOnComma && ch === ",") {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  if (quote) throw new InputError(`${context}: a quoted text is not closed.`);
  if (depth !== 0) throw new InputError(`${context}: a bracket or brace is not closed.`);
  if (splitOnComma) parts.push(text.slice(start));
  return parts;
}

function splitObjectPairs(text: string, context: string): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  for (const rawPair of scanTopLevel(text, true, context)) {
    const pair = rawPair.trim();
    if (!pair) continue;
    let depth = 0;
    let quote: '"' | "'" | null = null;
    let escaped = false;
    let colon = -1;
    for (let i = 0; i < pair.length; i += 1) {
      const ch = pair[i];
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "[" || ch === "{" || ch === "(") depth += 1;
      else if (ch === "]" || ch === "}" || ch === ")") depth -= 1;
      else if (depth === 0 && ch === ":") {
        colon = i;
        break;
      }
    }
    if (colon < 0) throw new InputError(`${context}: property "${pair}" must use key: value.`);
    pairs.push([pair.slice(0, colon).trim(), pair.slice(colon + 1).trim()]);
  }
  return pairs;
}

function parsePropertyName(raw: string, context: string): string {
  const text = raw.trim();
  if (!text) throw new InputError(`${context}: a property name is missing.`);
  if (text[0] === '"' || text[0] === "'") return parseStringToken(text, `${context} property name`);
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(text)) {
    throw new InputError(`${context}: property name "${text.slice(0, 40)}" is not valid.`);
  }
  return text;
}

function parseObject(raw: string, type: ContractType, context: string, depth: number): unknown {
  const text = raw.trim();
  if (!text.startsWith("{") || !text.endsWith("}")) {
    throw new InputError(`${context}: expected an object with { } around its properties.`);
  }
  const inner = text.slice(1, -1).trim();
  const result = new Map<string, unknown>();
  if (!inner) return Object.fromEntries(result);
  if (type.kind === "object") {
    const propMap = new Map(type.props.map((prop) => [prop.name, prop]));
    const seen = new Set<string>();
    for (const [rawKey, rawValue] of splitObjectPairs(inner, context)) {
      const key = parsePropertyName(rawKey, context);
      if (FORBIDDEN_KEYS.has(key)) throw new InputError(`${context}: property "${key}" is not allowed.`);
      if (seen.has(key)) throw new InputError(`${context}: property "${key}" is listed twice.`);
      seen.add(key);
      const prop = propMap.get(key);
      if (!prop) {
        if (type.allowsExtra) result.set(key, parseValue(rawValue, { kind: "any" }, `${context}.${key}`, depth + 1));
        else throw new InputError(`${context}: unexpected property "${key}".`);
        continue;
      }
      result.set(key, parseValue(rawValue, prop.type, `${context}.${key}`, depth + 1));
    }
    for (const prop of type.props) {
      if (!prop.optional && !seen.has(prop.name)) {
        throw new InputError(`${context}: missing required property "${prop.name}".`);
      }
    }
    return Object.fromEntries(result);
  }
  if (type.kind === "record") {
    for (const [rawKey, rawValue] of splitObjectPairs(inner, context)) {
      const key = parsePropertyName(rawKey, context);
      if (FORBIDDEN_KEYS.has(key)) throw new InputError(`${context}: property "${key}" is not allowed.`);
      result.set(key, parseValue(rawValue, type.value, `${context}.${key}`, depth + 1));
    }
    return Object.fromEntries(result);
  }
  // Generic object for unknown/any values.
  for (const [rawKey, rawValue] of splitObjectPairs(inner, context)) {
    const key = parsePropertyName(rawKey, context);
    if (FORBIDDEN_KEYS.has(key)) throw new InputError(`${context}: property "${key}" is not allowed.`);
    result.set(key, parseValue(rawValue, { kind: "any" }, `${context}.${key}`, depth + 1));
  }
  return Object.fromEntries(result);
}

function parseArray(raw: string, elementType: ContractType, context: string, depth: number): unknown[] {
  const text = raw.trim();
  if (!text.startsWith("[") || !text.endsWith("]")) {
    throw new InputError(`${context}: expected an array with [ ] around its items.`);
  }
  const inner = text.slice(1, -1).trim();
  if (!inner) return [];
  const parts = scanTopLevel(inner, true, context);
  if (parts.length === 1 && parts[0].trim() === "") return [];
  return parts.map((part, index) => parseValue(part, elementType, `${context}[${index}]`, depth + 1));
}

function parseTuple(raw: string, items: ContractType[], context: string, depth: number): unknown[] {
  const text = raw.trim();
  if (!text.startsWith("[") || !text.endsWith("]")) {
    throw new InputError(`${context}: expected a tuple like [${items.map(describeType).join(", ")}].`);
  }
  const inner = text.slice(1, -1).trim();
  const parts = inner ? scanTopLevel(inner, true, context) : [];
  if (parts.length !== items.length) {
    throw new InputError(`${context}: expected ${items.length} item${items.length === 1 ? "" : "s"}, got ${parts.length}.`);
  }
  return parts.map((part, index) => parseValue(part, items[index], `${context}[${index}]`, depth + 1));
}

function tryParse(raw: string, type: ContractType, context: string, depth: number): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: parseValue(raw, type, context, depth) };
  } catch (error) {
    return { ok: false, error: error instanceof InputError ? error.message : `${context}: invalid value.` };
  }
}

function parseUnion(raw: string, options: ContractType[], context: string, depth: number): unknown {
  const text = raw.trim();
  const ordered = [...options];
  const starts = {
    object: text.startsWith("{"),
    array: text.startsWith("["),
    quoted: text.startsWith('"') || text.startsWith("'"),
    boolean: text === "true" || text === "false",
    null: text === "null",
    number: NUMBER_RE.test(text),
  };
  const rank = (type: ContractType): number => {
    if (starts.quoted) return type.kind === "string" || type.kind === "literal" ? 0 : 3;
    if (starts.object) return type.kind === "object" || type.kind === "record" || type.kind === "any" ? 0 : 3;
    if (starts.array) return type.kind === "array" || type.kind === "tuple" || type.kind === "any" ? 0 : 3;
    if (starts.boolean) return type.kind === "boolean" || (type.kind === "literal" && typeof type.value === "boolean") || type.kind === "any" ? 0 : 3;
    if (starts.null) return type.kind === "null" || type.kind === "any" ? 0 : 3;
    if (starts.number) {
      if (type.kind === "number" || (type.kind === "literal" && typeof type.value === "number")) return 0;
      if (type.kind === "string" || (type.kind === "literal" && typeof type.value === "string")) return 1;
      if (type.kind === "any") return 2;
      return 3;
    }
    // Bare token: prefer an exact literal match, then a string, then generic.
    if (type.kind === "literal" && typeof type.value === "string" && type.value === text) return 0;
    if (type.kind === "string") return 1;
    if (type.kind === "literal" && typeof type.value === "string") return 2;
    if (type.kind === "any") return 3;
    return 4;
  };
  ordered.sort((a, b) => rank(a) - rank(b));
  const errors: string[] = [];
  for (const option of ordered) {
    const attempt = tryParse(text, option, context, depth);
    if (attempt.ok) return attempt.value;
    errors.push(attempt.error);
  }
  throw new InputError(errors[0] ?? `${context}: expected ${describeType({ kind: "union", options })}.`);
}

function parseValue(raw: string, type: ContractType, context: string, depth: number): unknown {
  if (depth > MAX_DEPTH) throw new InputError(`${context}: the input is nested too deeply.`);
  const text = raw.trim();
  if (!text) throw new InputError(`${context}: a value is missing.`);
  switch (type.kind) {
    case "string":
      return parseStringToken(text, context);
    case "number": {
      if (!NUMBER_RE.test(text)) throw new InputError(`${context}: expected a number, got "${text.slice(0, 40)}".`);
      const value = Number(text);
      if (!Number.isFinite(value)) throw new InputError(`${context}: the number is not finite.`);
      return value;
    }
    case "boolean":
      if (text === "true") return true;
      if (text === "false") return false;
      throw new InputError(`${context}: expected true or false.`);
    case "null":
      if (text === "null") return null;
      throw new InputError(`${context}: expected null.`);
    case "undefined":
      if (text === "undefined") return undefined;
      throw new InputError(`${context}: expected undefined.`);
    case "literal":
      if (typeof type.value === "boolean") {
        if (text === String(type.value)) return type.value;
        throw new InputError(`${context}: expected ${String(type.value)}.`);
      }
      if (typeof type.value === "number") {
        if (!NUMBER_RE.test(text) || Number(text) !== type.value) throw new InputError(`${context}: expected ${type.value}.`);
        return type.value;
      }
      if (parseStringToken(text, context) !== type.value) {
        throw new InputError(`${context}: expected "${type.value}".`);
      }
      return type.value;
    case "array":
      return parseArray(text, type.item, context, depth);
    case "tuple":
      return parseTuple(text, type.items, context, depth);
    case "object":
    case "record":
      return parseObject(text, type, context, depth);
    case "union":
      return parseUnion(text, type.options, context, depth);
    case "any": {
      if (text.startsWith('"') || text.startsWith("'")) return parseStringToken(text, context);
      if (text.startsWith("[") || text.startsWith("{")) return parseObjectOrArray(text, context, depth);
      if (text === "true") return true;
      if (text === "false") return false;
      if (text === "null") return null;
      if (NUMBER_RE.test(text)) {
        const value = Number(text);
        if (Number.isFinite(value)) return value;
      }
      return parseStringToken(text, context);
    }
  }
}

function parseObjectOrArray(text: string, context: string, depth: number): unknown {
  if (text.startsWith("[")) return parseArray(text, { kind: "any" }, context, depth);
  return parseObject(text, { kind: "any" }, context, depth);
}

function findCallWrapper(text: string, expectedName: string): { ok: true; argsText: string } | { ok: false; error: string } | null {
  const match = /^([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/.exec(text);
  if (!match) return null;
  const name = match[1];
  if (name !== expectedName) {
    return { ok: false, error: `Input must call ${expectedName}(...). Received ${name}(...).` };
  }
  const open = match[0].length - 1;
  let depth = 0;
  let quote: '"' | "'" | null = null;
  let escaped = false;
  let close = -1;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "(") depth += 1;
    else if (ch === ")") {
      depth -= 1;
      if (depth === 0) {
        close = i;
        break;
      }
    }
  }
  if (quote) return { ok: false, error: "The quoted text is not closed." };
  if (close < 0) return { ok: false, error: `Input is missing the closing ) for ${expectedName}(...).` };
  const trailing = text.slice(close + 1).trim();
  if (trailing && trailing !== ";") {
    return { ok: false, error: `Unexpected text after ${expectedName}(...): "${trailing.slice(0, 40)}".` };
  }
  return { ok: true, argsText: text.slice(open + 1, close) };
}

export function getTsInputContract(taskId: string): TsInputContract | null {
  return CONTRACTS[taskId] ?? null;
}

function acceptsEmptyString(type: ContractType): boolean {
  if (type.kind === "string" || type.kind === "any") return true;
  if (type.kind === "literal") return typeof type.value === "string" && type.value === "";
  if (type.kind === "union") return type.options.some((option) => acceptsEmptyString(option));
  return false;
}

export function parseTsCustomInput(taskId: string, rawInput: string): ParsedCustomInput {
  const contract = CONTRACTS[taskId];
  if (!contract) return { ok: false, error: "This task has no TypeScript function contract." };
  const exportName = contract.exportName;
  const raw = rawInput.trim();
  if (!raw) return { ok: false, error: "Enter a function call or argument list." };
  if (raw.length > MAX_INPUT_LENGTH) {
    return { ok: false, error: `Input is too long. Keep it below ${MAX_INPUT_LENGTH} characters.`, exportName };
  }
  try {
    let argsText: string;
    const wrapped = findCallWrapper(raw, exportName);
    if (wrapped) {
      if (!wrapped.ok) return { ok: false, error: wrapped.error, exportName };
      argsText = wrapped.argsText;
    } else {
      // Raw argument list without the wrapper, for example `5.5, 2`.
      if (/^[A-Za-z_$][A-Za-z0-9_$]*\s*\(/.test(raw)) {
        return { ok: false, error: `Input must call ${exportName}(...).`, exportName };
      }
      if (raw.includes(";") || raw.includes("=>")) {
        return { ok: false, error: "Input contains unsupported expression syntax.", exportName };
      }
      argsText = raw;
    }
    const inner = argsText.trim();
    const parts = inner ? scanTopLevel(argsText, true, "Input") : [];
    const parsedParts = parts.map((part) => part.trim());
    const required = contract.params.filter((param) => !param.optional).length;
    let args: unknown[];
    if (parsedParts.length === 1 && parsedParts[0] === "" && contract.zeroArgsAsEmptyString && required === 1) {
      args = [""];
    } else if (parsedParts.length === 0 && contract.zeroArgsAsEmptyString && required === 1) {
      args = [""];
    } else {
      if (parsedParts.length < required) {
        const missing = contract.params[parsedParts.length];
        return {
          ok: false,
          error: `Missing argument "${missing?.name ?? ""}". Expected ${required === contract.params.length ? required : `${required} to ${contract.params.length}`} argument${required === 1 ? "" : "s"} for ${exportName}(...), got ${parsedParts.length}.`,
          exportName,
        };
      }
      if (parsedParts.length > contract.params.length) {
        return {
          ok: false,
          error: `Too many arguments. ${exportName}(...) accepts ${contract.params.length} argument${contract.params.length === 1 ? "" : "s"}, got ${parsedParts.length}.`,
          exportName,
        };
      }
      args = parts.map((rawPart, index) => {
        const param = contract.params[index];
        const part = rawPart.trim();
        if (part.length === 0) {
          if (acceptsEmptyString(param.type)) return "";
          throw new InputError(`${exportName}(...) argument ${index + 1} (${param.name}) cannot be empty.`);
        }
        // Bare string arguments keep their spaces: task examples such as
        // saveNotes( hello ) expect the two edge spaces. One space after a
        // comma is treated as the separator (", ").
        if (param.type.kind === "string" && !part.startsWith('"') && !part.startsWith("'")) {
          let valuePart = rawPart;
          if (index > 0 && valuePart.startsWith(" ")) valuePart = valuePart.slice(1);
          return valuePart;
        }
        try {
          return parseValue(part, param.type, `Argument ${index + 1} (${param.name}: ${describeType(param.type)})`, 0);
        } catch (error) {
          const message = error instanceof InputError ? error.message : "invalid value";
          throw new InputError(`${message} for ${exportName}(...).`);
        }
      });
    }
    // Normalize JSON data through a string round-trip so no special prototypes
    // or host objects can enter the sandbox.
    const safeArgs = JSON.parse(JSON.stringify(args)) as unknown[];
    return { ok: true, args: safeArgs, executedInput: formatCallInput(exportName, safeArgs), exportName };
  } catch (error) {
    const message = error instanceof InputError ? error.message : "The input could not be parsed.";
    return { ok: false, error: message, exportName };
  }
}

export function formatArgForInput(value: unknown): string {
  if (typeof value === "string") {
    if (
      value.length > 0 &&
      value === value.trim() &&
      SAFE_BARE_STRING_RE.test(value) &&
      !/^(?:true|false|null|undefined)$/.test(value) &&
      !NUMBER_RE.test(value)
    ) {
      return value;
    }
    return JSON.stringify(value);
  }
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function formatCallInput(exportName: string, args: unknown[]): string {
  return `${exportName}(${args.map(formatArgForInput).join(", ")})`;
}

/** Converts the sandbox JSON result into the text a learner expects to see. */
export function formatReturnedValue(raw: string): string {
  if (raw === "undefined") return "undefined";
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === "string") return parsed;
    if (parsed === null) return "null";
    if (typeof parsed === "object") return JSON.stringify(parsed);
    return String(parsed);
  } catch {
    return raw;
  }
}
