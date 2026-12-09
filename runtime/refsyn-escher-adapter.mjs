import { ComponentImpl, recursiveImpl } from "../external/escher-ts/dist/components/component.js";
import {
  parseJsonSynthesisSpec,
  prepareJsonSynthesisJob,
} from "../external/escher-ts/dist/components/user-friendly-json.js";
import { AscendRecSynthesizer } from "../external/escher-ts/dist/synthesis/ascendrec/synthesizer.js";
import { componentTerm, ifTerm, showTerm, varTerm } from "../external/escher-ts/dist/types/term.js";
import { showType } from "../external/escher-ts/dist/types/type.js";
import { equalTermValue, greaterThan, valueError } from "../external/escher-ts/dist/types/value.js";

const defaultMaxCost = 20;
const defaultTimeoutMs = 4000;
const defaultSearchSizeFactor = 3;
// Default recursiveArgCostMode is "passthrough" in escher-ts (set ESCHER_TS_RECURSIVE_ARG_COST=standard to use standard cost).

const getProcessEnv = () => {
  if (typeof process === "undefined" || process === null) {
    return undefined;
  }
  return process.env;
};

const parseEnvInt = (name, fallback) => {
  const raw = getProcessEnv()?.[name];
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parseEnvNullableInt = (name, fallback) => {
  const raw = getProcessEnv()?.[name];
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  if (raw.trim().toLowerCase() === "null") {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parseEnvRecursiveArgCostMode = (name) => {
  const raw = getProcessEnv()?.[name]?.trim().toLowerCase();
  if (raw === "standard" || raw === "std") {
    return "standard";
  }
  if (raw === "passthrough") {
    return "passthrough";
  }
  return undefined;
};

const isRefType = (type) =>
  type.kind === "apply" && type.constructor.name === "Ref" && type.params.length === 1;

const isIntType = (type) =>
  type.kind === "apply" && type.constructor.name === "Int" && type.params.length === 0;

const isBoolType = (type) =>
  type.kind === "apply" && type.constructor.name === "Bool" && type.params.length === 0;

// JS identifiers may be non-ASCII, so a parameter name taken from the user's method is kept as is.
const isJsIdentifier = (raw) => /^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*$/u.test(raw);

const sanitizeJsIdentifier = (raw) => {
  if (isJsIdentifier(raw)) {
    return raw;
  }
  let out = "";
  for (const ch of raw) {
    out += /[A-Za-z0-9_$]/.test(ch) ? ch : "_";
  }
  if (out.length === 0) {
    return "_";
  }
  return /^[0-9]/.test(out) ? `_${out}` : out;
};

// Global names the emitted code reads; a parameter with one of these names would hide it, so such a
// parameter is renamed like `this`. Keep in sync with the code templates below.
const emittedGlobalNames = new Set(["Math", "Set", "RangeError", "undefined"]);

const resolveParamName = (raw, index) => {
  const sanitized = sanitizeJsIdentifier(raw);
  if (sanitized === "_" || /^_+$/.test(sanitized)) {
    return index === 0 ? "arg" : `arg${index}`;
  }
  if (sanitized === "this" || emittedGlobalNames.has(sanitized)) {
    return index === 0 ? `arg_${sanitized}` : `arg${index}_${sanitized}`;
  }
  return sanitized;
};

const isValidJsField = (raw) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(raw);

const fieldAccess = (baseExpr, field) =>
  isValidJsField(field) ? `(${baseExpr}).${field}` : `(${baseExpr})[${JSON.stringify(field)}]`;

// Translation contract: where escher-ts gives the term a value, the emitted JS terminates with the
// same value. Where escher-ts gives the error value (an undefined or absent field read, a cycle),
// the JS outcome is unspecified, so reads are plain property accesses.
// Traversals still fail on a revisited object so that a cyclic heap cannot hang.
const visit = (what) =>
  `if (__refsynSeen.has(__refsynCur)) { throw new RangeError("refsyn: ${what} met a cycle"); } __refsynSeen.add(__refsynCur);`;

// Recursion measure: the number of objects reachable from one reference input (the receiver or an
// explicit reference argument) along the chosen pointer fields. A recursive call must strictly lower
// it with every heap argument unchanged, so the order does not depend on reference ids. null reaches
// nothing.
const reachableCountCompare = (receiverIndex, classHeapIndex, invariantArgIndices, fields) => {
  const count = (ref, heap) => {
    if (ref?.tag !== "ref" || heap?.tag !== "list") {
      return null;
    }
    const seen = new Set();
    const stack = [ref.value];
    while (stack.length > 0) {
      const id = stack.pop();
      if (id === -1 || seen.has(id)) {
        continue;
      }
      const object = heap.elems[id];
      if (id < 0 || object?.tag !== "object") {
        return null;
      }
      seen.add(id);
      for (const field of fields) {
        const next = object.fields[field];
        if (next?.tag === "ref") {
          stack.push(next.value);
        }
      }
    }
    return seen.size;
  };
  return (callee, caller) => {
    if (!invariantArgIndices.every((index) => equalTermValue(callee[index], caller[index]))) {
      return false;
    }
    const after = count(callee[receiverIndex], callee[classHeapIndex]);
    const before = count(caller[receiverIndex], caller[classHeapIndex]);
    return after !== null && before !== null && after < before;
  };
};

// Recursion measure for calls that keep or freely move the receiver: no integer or boolean explicit
// argument grows (integers by absolute value, false below true) and at least one shrinks, with every
// heap argument unchanged. Reference arguments are not compared, so ids play no part.
const scalarArgsCompare = (scalarArgIndices, invariantArgIndices) => (callee, caller) => {
  if (!invariantArgIndices.every((index) => equalTermValue(callee[index], caller[index]))) {
    return false;
  }
  let shrinks = false;
  for (const index of scalarArgIndices) {
    if (greaterThan(callee[index], caller[index])) {
      return false;
    }
    shrinks ||= greaterThan(caller[index], callee[index]);
  }
  return shrinks;
};

// Arguments held fixed by the measure equal the caller's on every example, so a recursive call may
// name them by the parameter itself; escher-ts may have picked another variable with equal values.
const renameInvariantRecursiveArgs = (term, name, inputNames, invariantArgIndices) => {
  switch (term.kind) {
    case "component": {
      const args = term.args.map((arg) => renameInvariantRecursiveArgs(arg, name, inputNames, invariantArgIndices));
      return componentTerm(
        term.name,
        term.name === name ? args.map((arg, index) => (invariantArgIndices.includes(index) ? varTerm(inputNames[index]) : arg)) : args,
      );
    }
    case "if":
      return ifTerm(
        ...[term.condition, term.thenBranch, term.elseBranch].map((sub) =>
          renameInvariantRecursiveArgs(sub, name, inputNames, invariantArgIndices),
        ),
      );
    default:
      return term;
  }
};

const nonEmptySubsets = (items) => {
  const subsets = [];
  for (let mask = 1; mask < 1 << items.length; mask += 1) {
    subsets.push(items.filter((_, index) => mask & (1 << index)));
  }
  return subsets;
};

// The same measure in the emitted JS, so a recursive helper fails where escher-ts gives the error
// value instead of running forever.
const reachableCountJs = (fields) =>
  `(__refsynObj) => { const __refsynSeen = new Set(); const __refsynStack = [__refsynObj]; ` +
  `while (__refsynStack.length > 0) { const __refsynCur = __refsynStack.pop(); ` +
  `if (__refsynCur === null || typeof __refsynCur !== "object" || __refsynSeen.has(__refsynCur)) { continue; } ` +
  `__refsynSeen.add(__refsynCur); ${fields.map((field) => `__refsynStack.push(${fieldAccess("__refsynCur", field)});`).join(" ")} } ` +
  `return __refsynSeen.size; }`;

const containsCallTo = (term, name) => {
  switch (term.kind) {
    case "component":
      return term.name === name || term.args.some((arg) => containsCallTo(arg, name));
    case "if":
      return [term.condition, term.thenBranch, term.elseBranch].some((sub) => containsCallTo(sub, name));
    default:
      return false;
  }
};

const capitalize = (text) => (text.length === 0 ? text : text[0].toUpperCase() + text.slice(1));

// escher-ts skips a generated field accessor whose name is already taken, so a collision would
// make one field's component stand for another's; such tasks are refused before synthesis.
const assertDistinctFieldComponents = (rawTask) => {
  const meta = rawTask.refsynMeta ?? {};
  const taken = new Set([rawTask.name, ...(rawTask.components ?? []).map((c) => c.name)]);
  for (const field of [...(meta.valueFields ?? []), ...(meta.pointerFields ?? []), ...(meta.boolFields ?? [])]) {
    for (const name of [`${field}Of`, `has${capitalize(field)}`]) {
      if (taken.has(name)) {
        throw new Error(`field accessor '${name}' for field '${field}' collides with another component`);
      }
      taken.add(name);
    }
  }
};

const inferReturnKind = (returnType) => {
  if (isRefType(returnType)) {
    return "object";
  }
  if (isIntType(returnType)) {
    return "int";
  }
  if (isBoolType(returnType)) {
    return "bool";
  }
  return "unknown";
};

const createCompileContext = (rawTask, job) => {
  const meta = rawTask.refsynMeta;
  if (meta === undefined) {
    throw new Error(`refsynMeta is required for ${rawTask.name ?? "unnamed task"}`);
  }
  const receiverIndex = job.inputNames.indexOf(meta.thisRefName);
  if (receiverIndex < 0) {
    throw new Error(`receiver input '${meta.thisRefName}' is missing from synthesized signature`);
  }

  // Duplicate parameters are a syntax error, so names kept as written are reserved first and a
  // replacement name is numbered until it is unused.
  const bases = meta.explicitArgs.map((arg, index) => resolveParamName(arg.name, index));
  const reserved = new Set(bases.filter((base, index) => base === meta.explicitArgs[index].name));
  const taken = new Set();
  const uniqueName = (base, index) => {
    let unique = base;
    if (base !== meta.explicitArgs[index].name || taken.has(base)) {
      for (let suffix = 1; reserved.has(unique) || taken.has(unique); suffix += 1) {
        unique = `${base}_${suffix}`;
      }
    }
    taken.add(unique);
    return unique;
  };
  const explicitArgs = meta.explicitArgs.map((arg, index) => {
    const inputIndex = job.inputNames.indexOf(arg.name);
    if (inputIndex < 0) {
      throw new Error(`explicit arg '${arg.name}' is missing from synthesized signature`);
    }
    return {
      rawName: arg.name,
      paramName: uniqueName(bases[index], index),
      taskType: arg.taskType,
      inputIndex,
    };
  });

  const heapNames = new Set([meta.classHeapName, ...Object.values(meta.fieldHeapNames ?? {})]);
  const pointerFieldByHeapName = new Map(
    (meta.pointerFields ?? []).map((field) => [meta.fieldHeapNames?.[field], field]),
  );
  pointerFieldByHeapName.delete(undefined);
  const valueFieldByHeapName = new Map(
    (meta.valueFields ?? []).map((field) => [meta.fieldHeapNames?.[field], field]),
  );
  valueFieldByHeapName.delete(undefined);

  return {
    taskName: rawTask.name ?? "synthesized",
    jsMethodName: meta.jsMethodName,
    thisRefName: meta.thisRefName,
    selfCode: "this",
    inputNames: job.inputNames,
    receiverIndex,
    explicitArgs,
    heapNames,
    valueFields: new Set(meta.valueFields ?? []),
    pointerFields: new Set(meta.pointerFields ?? []),
    boolFields: new Set(meta.boolFields ?? []),
    pointerFieldByHeapName,
    valueFieldByHeapName,
    primaryValueField: meta.valueFields?.[0] ?? null,
    primaryPointerField: meta.pointerFields?.[0] ?? null,
    returnKind: inferReturnKind(job.returnType),
  };
};

const variableNameFromTerm = (term) => {
  if (term?.kind === "variable") {
    return term.name;
  }
  if (term?.kind === "var") {
    return term.name;
  }
  return null;
};

const pointerFieldFromHeapArg = (term, ctx) => {
  const heapName = variableNameFromTerm(term);
  if (heapName !== null && ctx.pointerFieldByHeapName.has(heapName)) {
    return ctx.pointerFieldByHeapName.get(heapName);
  }
  return ctx.primaryPointerField;
};

const valueFieldFromHeapArg = (term, ctx) => {
  const heapName = variableNameFromTerm(term);
  if (heapName !== null && ctx.valueFieldByHeapName.has(heapName)) {
    return ctx.valueFieldByHeapName.get(heapName);
  }
  return ctx.primaryValueField;
};

const compileVar = (name, ctx) => {
  if (name === ctx.thisRefName) {
    return { code: ctx.selfCode, kind: "object" };
  }

  const explicit = ctx.explicitArgs.find((arg) => arg.rawName === name);
  if (explicit !== undefined) {
    if (explicit.taskType.startsWith("Ref[")) {
      return { code: explicit.paramName, kind: "object" };
    }
    if (explicit.taskType === "Int") {
      return { code: explicit.paramName, kind: "int" };
    }
    if (explicit.taskType === "Bool") {
      return { code: explicit.paramName, kind: "bool" };
    }
    return { code: explicit.paramName, kind: "unknown" };
  }

  if (ctx.heapNames.has(name)) {
    throw new Error(`heap variable '${name}' cannot appear directly in generated JS`);
  }

  throw new Error(`unknown variable '${name}' in generated term`);
};

const compileAutoFieldComponent = (name, args, ctx) => {
  for (const field of ctx.boolFields) {
    if (name === `${field}Of` || name === `has${capitalize(field)}`) {
      if (args.length < 2) {
        throw new Error(`${name} expects receiver + heap args`);
      }
      const base = compileExpr(args[0], ctx);
      // escher-ts keeps the boolean in the slot; the test answers false on undefined or absent, as
      // for an integer field.
      return name === `${field}Of`
        ? { code: fieldAccess(base.code, field), kind: "bool" }
        : { code: `(${fieldAccess(base.code, field)} !== undefined)`, kind: "bool" };
    }
  }
  for (const field of [...ctx.valueFields, ...ctx.pointerFields]) {
    if (name === `${field}Of`) {
      if (args.length < 2) {
        throw new Error(`${name} expects receiver + heap args`);
      }
      // A value field's slot only names the object, so in escher-ts it compares and tests like the
      // object itself; only loadInt gives it the meaning of the field, see compileValueFieldRead.
      if (!ctx.pointerFields.has(field)) {
        throw new Error(`${name} is only supported as the reference read by loadInt`);
      }
      const base = compileExpr(args[0], ctx);
      return { code: fieldAccess(base.code, field), kind: "object" };
    }
    if (name === `has${capitalize(field)}`) {
      if (args.length < 2) {
        throw new Error(`${name} expects receiver + heap args`);
      }
      const base = compileExpr(args[0], ctx);
      if (ctx.pointerFields.has(field)) {
        return { code: `(${fieldAccess(base.code, field)} !== null)`, kind: "bool" };
      }
      // As with loadInt, the value heap passed last decides which field is tested.
      const tested = ctx.valueFieldByHeapName.get(variableNameFromTerm(args[2]));
      if (tested === undefined) {
        throw new Error(`${name} must test the heap of a value field`);
      }
      return { code: `(${fieldAccess(base.code, tested)} !== undefined)`, kind: "bool" };
    }
  }
  return null;
};

// Every value field's slot holds the index of its own object, and the heap passed to loadInt
// decides which field is read: loadInt(valHeap, keyOf(o, ...)) is o.val, not o.key.
const compileValueFieldRead = (heapTerm, slotTerm, ctx) => {
  const heapName = variableNameFromTerm(heapTerm);
  const field = heapName === null ? undefined : ctx.valueFieldByHeapName.get(heapName);
  if (field === undefined) {
    throw new Error("loadInt must read the heap of a value field");
  }
  const owner =
    slotTerm?.kind === "component" &&
    [...ctx.valueFields].some((valueField) => slotTerm.name === `${valueField}Of`) &&
    slotTerm.args.length >= 2
      ? compileExpr(slotTerm.args[0], ctx)
      : null;
  if (owner === null || owner.kind !== "object") {
    throw new Error("loadInt is only supported on a value field reference of an object");
  }
  // The reference component names the heap of a value field, possibly another one than loadInt reads.
  if (slotTerm.args[2] !== undefined && !ctx.valueFieldByHeapName.has(variableNameFromTerm(slotTerm.args[2]))) {
    throw new Error(`${slotTerm.name} must name the heap of a value field`);
  }
  return fieldAccess(owner.code, field);
};

const compileRecursiveCall = (args, ctx) => {
  const receiverTerm = args[ctx.receiverIndex];
  if (receiverTerm === undefined) {
    throw new Error(`recursive call is missing receiver arg at index ${ctx.receiverIndex}`);
  }
  const receiver = compileExpr(receiverTerm, ctx);
  if (receiver.kind !== "object") {
    throw new Error("recursive receiver must compile to an object expression");
  }
  // The JS drops heap arguments and reads the one live heap, which matches escher-ts only if the
  // call passes each heap variable on unchanged; equal values on the examples are not enough.
  args.forEach((term, index) => {
    if (index === ctx.receiverIndex || ctx.explicitArgs.some((arg) => arg.inputIndex === index)) {
      return;
    }
    if (variableNameFromTerm(term) !== ctx.inputNames[index]) {
      throw new Error(`recursive call must pass heap '${ctx.inputNames[index]}' unchanged`);
    }
  });
  const callArgs = ctx.explicitArgs.map((arg) => {
    const term = args[arg.inputIndex];
    if (term === undefined) {
      throw new Error(`recursive call is missing explicit arg '${arg.rawName}'`);
    }
    return compileExpr(term, ctx).code;
  });
  // A local function rather than a method call: the receiver may be null, and inner calls do not go
  // through the method that callers (and the whole-method validator) see. The new receiver and
  // arguments are evaluated outside, so the internal names never hide a parameter they mention.
  const { names } = ctx.recursion;
  const newArgs = ctx.explicitArgs.map((_, index) => names.args[index]);
  return {
    code:
      `((${[names.next, ...newArgs].join(", ")}) => { if (!(${recursionCheckJs(ctx, newArgs)})) ` +
      `{ throw new RangeError("refsyn: ${ctx.jsMethodName} recursion does not shrink its ${
        ctx.recursion.measure === SCALAR_ARGS ? "arguments" : Array.isArray(ctx.recursion.measure) ? "receiver" : "reference argument"
      }"); } ` +
      `return ${names.rec}(${[names.next, ...newArgs].join(", ")}); })(${[receiver.code, ...callArgs].join(", ")})`,
    kind: ctx.returnKind,
  };
};

// The JS form of the measure the helper was synthesized with, comparing the new call against the
// current one (whose arguments are the local function's parameters).
const recursionCheckJs = (ctx, newArgs) => {
  const { names, measure } = ctx.recursion;
  if (measure !== SCALAR_ARGS && !Array.isArray(measure)) {
    const i = measure.explicitIndex;
    return `${names.count}(${newArgs[i]}) < ${names.count}(${ctx.explicitArgs[i].paramName})`;
  }
  if (measure !== SCALAR_ARGS) {
    return `${names.count}(${names.next}) < ${names.count}(${names.self})`;
  }
  const pairs = ctx.explicitArgs
    .map((arg, index) => ({ arg, now: arg.paramName, next: newArgs[index] }))
    .filter(({ arg }) => arg.taskType === "Int" || arg.taskType === "Bool");
  const notGreater = pairs.map(({ arg, now, next }) =>
    arg.taskType === "Int" ? `Math.abs(${next}) <= Math.abs(${now})` : `!(${next} && !${now})`,
  );
  const smaller = pairs.map(({ arg, now, next }) =>
    arg.taskType === "Int" ? `Math.abs(${next}) < Math.abs(${now})` : `(!${next} && ${now})`,
  );
  return `${[...notGreater, `(${smaller.join(" || ") || "false"})`].join(" && ")}`;
};

const compileComponent = (name, args, ctx) => {
  if (name === ctx.taskName) {
    return compileRecursiveCall(args, ctx);
  }

  const autoField = compileAutoFieldComponent(name, args, ctx);
  if (autoField !== null) {
    return autoField;
  }

  switch (name) {
    case "nthNextRef": {
      if (args.length !== 4) {
        throw new Error("nthNextRef expects 4 args");
      }
      const fieldName = pointerFieldFromHeapArg(args[2], ctx);
      if (fieldName === null) {
        throw new Error("nthNextRef requires at least one pointer field");
      }
      const base = compileExpr(args[0], ctx);
      const steps = compileExpr(args[3], ctx);
      return {
        code:
          `((__refsynCur, __refsynSteps) => { ` +
          `while (__refsynSteps > 0 && __refsynCur !== null) { __refsynCur = ${fieldAccess("__refsynCur", fieldName)}; __refsynSteps -= 1; } ` +
          `return __refsynCur; })(${base.code}, ${steps.code})`,
        kind: "object",
      };
    }
    case "findByValueRef": {
      if (args.length !== 5) {
        throw new Error("findByValueRef expects 5 args");
      }
      const pointerField = pointerFieldFromHeapArg(args[2], ctx);
      const valueField = valueFieldFromHeapArg(args[3], ctx);
      if (pointerField === null || valueField === null) {
        throw new Error("findByValueRef requires one pointer field and one value field");
      }
      const base = compileExpr(args[0], ctx);
      const target = compileExpr(args[4], ctx);
      return {
        code:
          `((__refsynCur, __refsynTarget) => { const __refsynSeen = new Set(); ` +
          `while (__refsynCur !== null) { ${visit("findByValueRef")} ` +
          `if (${fieldAccess("__refsynCur", valueField)} === __refsynTarget) { return __refsynCur; } ` +
          `__refsynCur = ${fieldAccess("__refsynCur", pointerField)}; } return null; })(${base.code}, ${target.code})`,
        kind: "object",
      };
    }
    case "last_ptr": {
      if (args.length !== 2) {
        throw new Error("last_ptr expects 2 args");
      }
      const fieldName = pointerFieldFromHeapArg(args[1], ctx);
      if (fieldName === null) {
        throw new Error("last_ptr requires at least one pointer field");
      }
      const base = compileExpr(args[0], ctx);
      return {
        code:
          `((__refsynCur) => { const __refsynSeen = new Set(); ` +
          `while (__refsynCur !== null) { ${visit("last_ptr")} ` +
          `const __refsynNext = ${fieldAccess("__refsynCur", fieldName)}; if (__refsynNext === null) { return __refsynCur; } __refsynCur = __refsynNext; } ` +
          `return null; })(${base.code})`,
        kind: "object",
      };
    }
    case "penultimateRef": {
      if (args.length !== 2) {
        throw new Error("penultimateRef expects 2 args");
      }
      const fieldName = pointerFieldFromHeapArg(args[1], ctx);
      if (fieldName === null) {
        throw new Error("penultimateRef requires at least one pointer field");
      }
      const base = compileExpr(args[0], ctx);
      return {
        code:
          `((__refsynCur) => { const __refsynSeen = new Set(); ` +
          `while (__refsynCur !== null) { ${visit("penultimateRef")} ` +
          `const __refsynNext = ${fieldAccess("__refsynCur", fieldName)}; if (__refsynNext === null) { return null; } ` +
          `if (${fieldAccess("__refsynNext", fieldName)} === null) { return __refsynCur; } __refsynCur = __refsynNext; } ` +
          `return null; })(${base.code})`,
        kind: "object",
      };
    }
    case "loadInt": {
      if (args.length !== 2) {
        throw new Error("loadInt expects 2 args");
      }
      return { code: compileValueFieldRead(args[0], args[1], ctx), kind: "int" };
    }
    case "isNull": {
      if (args.length !== 1) {
        throw new Error("isNull expects 1 arg");
      }
      const value = compileExpr(args[0], ctx);
      return { code: `(${value.code} === null)`, kind: "bool" };
    }
    case "equal": {
      if (args.length !== 2) {
        throw new Error("equal expects 2 args");
      }
      const left = compileExpr(args[0], ctx);
      const right = compileExpr(args[1], ctx);
      return { code: `(${left.code} === ${right.code})`, kind: "bool" };
    }
    case "and": {
      if (args.length !== 2) {
        throw new Error("and expects 2 args");
      }
      const left = compileExpr(args[0], ctx);
      const right = compileExpr(args[1], ctx);
      return { code: `((${left.code}) && (${right.code}))`, kind: "bool" };
    }
    case "or": {
      if (args.length !== 2) {
        throw new Error("or expects 2 args");
      }
      const left = compileExpr(args[0], ctx);
      const right = compileExpr(args[1], ctx);
      return { code: `((${left.code}) || (${right.code}))`, kind: "bool" };
    }
    case "not": {
      if (args.length !== 1) {
        throw new Error("not expects 1 arg");
      }
      const value = compileExpr(args[0], ctx);
      return { code: `!(${value.code})`, kind: "bool" };
    }
    case "isZero": {
      if (args.length !== 1) {
        throw new Error("isZero expects 1 arg");
      }
      const value = compileExpr(args[0], ctx);
      return { code: `(${value.code} === 0)`, kind: "bool" };
    }
    case "isNonNeg": {
      if (args.length !== 1) {
        throw new Error("isNonNeg expects 1 arg");
      }
      const value = compileExpr(args[0], ctx);
      return { code: `(${value.code} >= 0)`, kind: "bool" };
    }
    case "inc": {
      if (args.length !== 1) {
        throw new Error("inc expects 1 arg");
      }
      const value = compileExpr(args[0], ctx);
      return { code: `(${value.code} + 1)`, kind: "int" };
    }
    case "dec": {
      if (args.length !== 1) {
        throw new Error("dec expects 1 arg");
      }
      const value = compileExpr(args[0], ctx);
      return { code: `(${value.code} - 1)`, kind: "int" };
    }
    case "neg": {
      if (args.length !== 1) {
        throw new Error("neg expects 1 arg");
      }
      const value = compileExpr(args[0], ctx);
      return { code: `-(${value.code})`, kind: "int" };
    }
    case "plus": {
      if (args.length !== 2) {
        throw new Error("plus expects 2 args");
      }
      const left = compileExpr(args[0], ctx);
      const right = compileExpr(args[1], ctx);
      return { code: `(${left.code} + ${right.code})`, kind: "int" };
    }
    case "zero":
      return { code: "0", kind: "int" };
    case "trueConst":
      return { code: "true", kind: "bool" };
    case "falseConst":
      return { code: "false", kind: "bool" };
    case "leInt": {
      if (args.length !== 2) {
        throw new Error("leInt expects 2 args");
      }
      const left = compileExpr(args[0], ctx);
      const right = compileExpr(args[1], ctx);
      return { code: `(${left.code} <= ${right.code})`, kind: "bool" };
    }
    default:
      throw new Error(`unsupported component '${name}' in refsyn adapter codegen`);
  }
};

// Every operator result is parenthesized, so a translated subterm keeps its meaning wherever it is placed.
const compileExpr = (term, ctx) => {
  switch (term.kind) {
    case "var":
      return compileVar(term.name, ctx);
    case "component":
      return compileComponent(term.name, term.args, ctx);
    case "if": {
      const cond = compileExpr(term.condition, ctx);
      const thenExpr = compileExpr(term.thenBranch, ctx);
      const elseExpr = compileExpr(term.elseBranch, ctx);
      return {
        code: `(${cond.code}) ? (${thenExpr.code}) : (${elseExpr.code})`,
        kind: thenExpr.kind === elseExpr.kind ? thenExpr.kind : "unknown",
      };
    }
    default:
      throw new Error(`unsupported term kind '${term.kind}' in refsyn adapter codegen`);
  }
};

// `measure` is the recursion measure the term was synthesized with: a list of pointer fields (from the
// receiver), { explicitIndex, fields } (from that explicit argument), or SCALAR_ARGS. A recursive term is refused without one.
const compileRefsynMethod = (rawTask, job, term, measure = null) => {
  const ctx = createCompileContext(rawTask, job);
  const params = ctx.explicitArgs.map((arg) => arg.paramName);
  if (!containsCallTo(term, ctx.taskName)) {
    const expr = compileExpr(term, ctx);
    return `${ctx.jsMethodName}(${params.join(", ")}) { return ${expr.code}; }`;
  }
  if (measure === null) {
    throw new Error("a recursive helper needs a recursion measure");
  }
  // Internal names are numbered until no parameter uses them.
  const taken = new Set(params);
  const fresh = (base) => {
    let name = base;
    for (let suffix = 1; taken.has(name); suffix += 1) {
      name = `${base}_${suffix}`;
    }
    taken.add(name);
    return name;
  };
  const names = {
    self: fresh("__refsynSelf"),
    next: fresh("__refsynNext"),
    count: fresh("__refsynCount"),
    rec: fresh("__refsynRec"),
    args: params.map((_, index) => fresh(`__refsynArg${index}`)),
  };
  ctx.recursion = { names, measure };
  ctx.selfCode = names.self;
  const expr = compileExpr(term, ctx);
  const count = measure === SCALAR_ARGS ? "" : `const ${names.count} = ${reachableCountJs(Array.isArray(measure) ? measure : measure.fields)}; `;
  return (
    `${ctx.jsMethodName}(${params.join(", ")}) { ${count}` +
    `const ${names.rec} = (${[names.self, ...params].join(", ")}) => ${expr.code}; ` +
    `return ${names.rec}(${["this", ...params].join(", ")}); }`
  );
};

const SCALAR_ARGS = "scalar-args";

// Tries each recursion measure — every non-empty set of pointer fields from the receiver, then from
// each explicit reference argument, then the integer and boolean explicit arguments — and keeps the cheapest result (then the lowest level, then the first measure).
// Each measure gets the full time budget.
const synthesizeWithMeasures = (rawTask, job, options) => {
  const meta = rawTask.refsynMeta ?? {};
  const receiverIndex = job.inputNames.indexOf(meta.thisRefName);
  const classHeapIndex = job.inputNames.indexOf(meta.classHeapName);
  const invariant = job.recursiveInvariantArgIndices;
  const scalarArgIndices = (meta.explicitArgs ?? [])
    .filter((arg) => arg.taskType === "Int" || arg.taskType === "Bool")
    .map((arg) => job.inputNames.indexOf(arg.name))
    .filter((index) => index >= 0);
  const measures = [];
  if (receiverIndex >= 0 && classHeapIndex >= 0) {
    for (const fields of nonEmptySubsets(meta.pointerFields ?? [])) {
      measures.push({ measure: fields, compare: reachableCountCompare(receiverIndex, classHeapIndex, invariant, fields) });
    }
  }
  // The same measure on each explicit reference argument (e.g. walking `other` up to its root).
  if (classHeapIndex >= 0) {
    (meta.explicitArgs ?? []).forEach((arg, explicitIndex) => {
      const argIndex = job.inputNames.indexOf(arg.name);
      if (!arg.taskType.startsWith("Ref[") || argIndex < 0 || invariant.includes(argIndex)) {
        return;
      }
      for (const fields of nonEmptySubsets(meta.pointerFields ?? [])) {
        measures.push({ measure: { explicitIndex, fields }, compare: reachableCountCompare(argIndex, classHeapIndex, invariant, fields) });
      }
    });
  }
  if (scalarArgIndices.length > 0) {
    measures.push({ measure: SCALAR_ARGS, compare: scalarArgsCompare(scalarArgIndices, invariant) });
  }
  if (measures.length === 0) {
    // Nothing can shrink, so no recursive call is admitted.
    measures.push({ measure: null, compare: () => false });
  }
  const signature = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };
  let best = null;
  for (const { measure, compare } of measures) {
    let result;
    try {
      result = new AscendRecSynthesizer({
        ...options,
        useReductionRules: true,
        onlyForwardSearch: false,
        argListCompare: compare,
        recursiveInvariantArgIndices: invariant,
      }).synthesize(job.functionName, job.inputTypes, job.inputNames, job.returnType, job.env, job.examples);
    } catch (error) {
      // A measure can admit recursions as deep as an argument's value (lowering an integer by one),
      // whose evaluation overflows the stack; that measure gives no result, the others still count.
      if (error instanceof RangeError) {
        continue;
      }
      throw error;
    }
    if (result === null) {
      continue;
    }
    const body = renameInvariantRecursiveArgs(result.program.body, job.functionName, job.inputNames, invariant);
    const impl = recursiveImpl(signature, job.env, compare, body, { enforceDecreasingMeasure: true, invariantArgIndices: invariant });
    if (!job.examples.every(([args, expected]) => equalTermValue(impl.executeEfficient(args), expected))) {
      continue;
    }
    const { cost, depth } = result.program;
    if (best === null || cost < best.cost || (cost === best.cost && depth < best.depth)) {
      best = { body, cost, depth, measure };
    }
  }
  return best;
};

const renderOutcome = (taskName, inputNames, inputTypes, returnType, body) =>
  `${taskName}(${inputNames
    .map((name, index) => `@${name}: ${showType(inputTypes[index])}`)
    .join(", ")}): ${showType(returnType)} =\n  ${showTerm(body)}`;

// escher-ts' `equal` is polymorphic, so it also compares whole heaps (the arrays of objects or of a
// field's values), which have no counterpart in JS. Comparing heaps gives the error value, so no
// term uses it; integers, booleans and references are compared as before.
const withoutHeapEquality = (job) => {
  const equal = job.env.get("equal");
  if (equal === undefined) {
    return job;
  }
  const restricted = new ComponentImpl(
    equal.name,
    equal.inputTypes,
    equal.returnType,
    (args) => (args.some((arg) => arg?.tag === "list") ? valueError : equal.impl(args)),
    equal.callByValue,
    equal.isReducible,
  );
  return { ...job, env: new Map([...job.env].map(([name, impl]) => [name, name === "equal" ? restricted : impl])) };
};

export const runRefsynTasks = (rawTasks, options = {}) => {
  const maxCost = options.maxCost ?? parseEnvInt("ESCHER_TS_MAX_COST", defaultMaxCost);
  const timeoutMs =
    options.timeoutMs ?? parseEnvNullableInt("ESCHER_TS_TIMEOUT_MS", defaultTimeoutMs);
  const searchSizeFactor =
    options.searchSizeFactor ??
    parseEnvInt("ESCHER_TS_SEARCH_SIZE_FACTOR", defaultSearchSizeFactor);
  const recursiveArgCostMode =
    options.recursiveArgCostMode ?? parseEnvRecursiveArgCostMode("ESCHER_TS_RECURSIVE_ARG_COST");
  const synthOptions = {
    maxCost,
    timeoutMs,
    searchSizeFactor,
    ...(recursiveArgCostMode !== undefined ? { recursiveArgCostMode } : {}),
  };

  return rawTasks.map((rawTask) => {
    const taskName = rawTask.name ?? "synthesized";
    // Kept when translation fails, so that the term the search chose can be inspected.
    let rendered = null;
    try {
      assertDistinctFieldComponents(rawTask);
      const spec = parseJsonSynthesisSpec(JSON.stringify(rawTask));
      const job = withoutHeapEquality(prepareJsonSynthesisJob(spec));
      const result = synthesizeWithMeasures(rawTask, job, synthOptions);

      if (result === null) {
        return {
          name: taskName,
          success: false,
          rendered: null,
          error: `escher-ts could not synthesize '${taskName}' within the configured budget`,
          compiled_js: null,
        };
      }

      rendered = renderOutcome(
        taskName,
        job.inputNames,
        job.inputTypes,
        job.returnType,
        result.body,
      );

      const compiledJs = compileRefsynMethod(rawTask, job, result.body, result.measure);

      return {
        name: taskName,
        success: true,
        rendered,
        error: null,
        compiled_js: compiledJs,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        name: taskName,
        success: false,
        rendered,
        error: message,
        compiled_js: null,
      };
    }
  });
};

export const runRefsynTasksJson = (jsonText, options = {}) => {
  const parsed = JSON.parse(jsonText);
  if (!Array.isArray(parsed)) {
    throw new Error("refsyn runner expects a JSON array of task specs");
  }
  return JSON.stringify(runRefsynTasks(parsed, options));
};

export const applyRefsynTaskOutcomes = (response, outcomes) => {
  const existing = Array.isArray(response.escher_results) ? response.escher_results : [];
  const merged = existing.slice();

  for (const outcome of outcomes) {
    merged.push({
      name: outcome.name,
      success: outcome.success,
      rendered: outcome.rendered,
      error: outcome.error,
    });

    if (outcome.success && typeof outcome.compiled_js === "string" && outcome.compiled_js.length > 0) {
      response.code.push(outcome.compiled_js);
      response.individual_codes.push(`${outcome.name}: ${outcome.compiled_js}`);
      continue;
    }

    if (typeof outcome.error === "string" && outcome.error.length > 0) {
      response.individual_codes.push(`${outcome.name}: ERROR ${outcome.error}`);
      continue;
    }

    if (typeof outcome.rendered === "string" && outcome.rendered.length > 0) {
      response.individual_codes.push(
        `${outcome.name}: ERROR compiled_js missing for rendered term ${outcome.rendered}`,
      );
      continue;
    }

    response.individual_codes.push(`${outcome.name}: no output`);
  }

  response.escher_results = merged;
};

export { compileRefsynMethod, SCALAR_ARGS };
