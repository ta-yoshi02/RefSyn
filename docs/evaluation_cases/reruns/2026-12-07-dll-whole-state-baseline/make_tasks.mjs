// Generates:
// 1. MOLD RefSyn request payloads in requests/<method>.json for the 10 DLNode methods
//    using the exact sequential 3-call scenarios of programs.mjs.
// 2. Whole-State Transformation PBE task files:
//    - tasks_strict_w.json / tasks_strict_wr.json (strict-no-nth: field readers + nullRef + tripleHeap, no nthNextRef)
//    - tasks_with_nth_w.json / tasks_with_nth_wr.json (with-nth: adds nthNextRef)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLASS, METHOD_ORDER, methods, classSource, mainScenario } from "./programs.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const isObject = (v) => v !== null && typeof v === "object";
const FIELDS = ["val", "prev", "next"];
const loadClass = (name) => new Function(`${classSource(name)}\nreturn DLNode;`)();

const visGraph = JSON.parse(
  fs.readFileSync(path.join(root, "tests/recordings/popBack/request.json"), "utf8"),
).vis_graph;

const baseComponents = (withNth) => {
  const lib = [
    "isNull", "equal", "and", "or", "not",
    "isZero", "isNonNeg", "zero", "inc", "dec",
    "head", "tail", "cons", "nil", "concat", "insert", "length",
  ].map((name) => ({ name, kind: "libraryRef", ref: name }));

  if (withNth) {
    lib.push({
      name: "nthNextRef",
      kind: "js",
      inputTypes: ["Ref[Object[DLNode]]", "List[Object[DLNode]]", "List[Ref[Object[DLNode]]]", "Int"],
      returnType: "Ref[Object[DLNode]]",
      args: ["s", "nodes", "h", "k"],
      bodyJs:
        "const nx = (h, i) => (i >= 0 && i < h.length && h[i] && typeof h[i].ref === 'number' ? h[i].ref : null); if (k < 0) return 'error'; let c = s.ref; if (c === -1) return { ref: -1 }; if (c >= nodes.length) return 'error'; for (let r = k; r > 0; r -= 1) { if (c === -1) return { ref: -1 }; const n = nx(h, c); if (n === null) return 'error'; c = n; } return { ref: c };",
    });
  }

  lib.push(
    {
      name: "nullRef",
      kind: "js",
      inputTypes: [],
      returnType: "Ref[Object[DLNode]]",
      args: [],
      bodyJs: "return { ref: -1 };",
    },
    {
      name: "tripleHeap",
      kind: "js",
      inputTypes: ["List[Int]", "List[Ref[Object[DLNode]]]", "List[Ref[Object[DLNode]]]"],
      returnType: "Pair[List[Int],Pair[List[Ref[Object[DLNode]]],List[Ref[Object[DLNode]]]]]",
      args: ["vals", "nexts", "prevs"],
      bodyJs: "return { pair: [vals, { pair: [nexts, prevs] }] };",
    },
    { name: "storeAtRef", kind: "libraryRef", ref: "storeAtRef" },
    { name: "freshRefFromHeap", kind: "libraryRef", ref: "freshRefFromHeap" },
  );
  return lib;
};

function runScenario(name) {
  const Cls = loadClass(name);
  const { ids, steps } = mainScenario(Cls, name);
  const calls = [];
  const cases = [];
  const wholeExamples = [];
  let prevReturn = undefined;

  steps.forEach((stepFn, idx) => {
    const label = `main${idx + 1}`;
    const { receiver, args } = stepFn(prevReturn);
    const order = [];
    const seen = new Set();
    const visit = (o) => {
      if (!isObject(o) || seen.has(o)) return;
      seen.add(o);
      order.push(o);
      for (const f of ["next", "prev"]) visit(o[f]);
    };
    visit(receiver);
    args.forEach(visit);
    for (const o of ids.keys()) visit(o);

    const before = new Map(order.map((o) => [o, Object.fromEntries(FIELDS.map((f) => [f, o[f]]))]));
    const encStr = (v) => (isObject(v) ? { ref: ids.get(v) } : v ?? null);
    const objects = order.map((o) => ({
      id: ids.get(o),
      className: CLASS,
      fields: Object.fromEntries(FIELDS.map((f) => [f, encStr(o[f])])),
    }));
    const values = Object.fromEntries(order.map((o) => [`${ids.get(o)}-val`, o.val]));
    const encodedArgs = args.map(encStr);

    // Whole-state input encoding
    const idxMap = new Map(order.map((o, i) => [o, i]));
    const encIdx = (v) => ({ ref: isObject(v) ? idxMap.get(v) : -1 });
    const inValHeap = order.map((o) => o.val);
    const inNextHeap = order.map((o) => encIdx(o.next));
    const inPrevHeap = order.map((o) => encIdx(o.prev));
    const inNodeHeap = order.map((o, i) => ({
      object: {
        className: CLASS,
        fields: { val: { ref: i }, next: inNextHeap[i], prev: inPrevHeap[i] },
      },
    }));
    const wsInput = [
      encIdx(receiver),
      inNodeHeap,
      inValHeap,
      inNextHeap,
      inPrevHeap,
      ...args.map((a) => (isObject(a) ? encIdx(a) : a)),
    ];

    const returned = receiver[name](...args);
    prevReturn = returned;

    const created = new Map();
    const discover = (o) => {
      if (!isObject(o) || ids.has(o) || created.has(o)) return;
      created.set(o, `__${label}t${created.size + 1}`);
      for (const f of ["next", "prev"]) discover(o[f]);
    };
    for (const o of order) for (const f of ["next", "prev"]) discover(o[f]);
    discover(returned);
    const idOf = (o) => ids.get(o) ?? created.get(o);

    let literals = 0;
    const literal = (v) => {
      const id = `__${label}l${++literals}`;
      return [id, { editType: "addNode", id, label: String(v), isLiteral: true, type: "number" }];
    };
    const ops = [];
    for (const [, id] of created) ops.push({ editType: "addNode", id, label: CLASS, isLiteral: false });
    for (const [o, id] of created) {
      for (const f of FIELDS) {
        const v = o[f];
        if (isObject(v)) ops.push({ editType: "addEdge", from: id, to: idOf(v), label: f });
        else if (typeof v === "number") {
          const [lit, op] = literal(v);
          ops.push(op, { editType: "addEdge", from: id, to: lit, label: f });
        }
      }
    }
    for (const o of order) {
      const id = ids.get(o);
      for (const f of FIELDS) {
        const old = before.get(o)[f];
        const now = o[f];
        if (old === now) continue;
        if (!isObject(now) && typeof now === "number") {
          const [lit, op] = literal(now);
          ops.push(op, { editType: "editEdgeReference", from: id, oldTo: `${id}-${f}`, newTo: lit, label: f });
        } else if (old === null || old === undefined) {
          ops.push({ editType: "addEdge", from: id, to: idOf(now), label: f });
        } else if (now === null) {
          ops.push({ editType: "deleteEdge", from: id, to: idOf(old), label: f });
        } else {
          ops.push({ editType: "editEdgeReference", from: id, oldTo: idOf(old), newTo: idOf(now), label: f });
        }
      }
    }
    if (isObject(returned)) ops.push({ editType: "addVariable", to: idOf(returned), label: "return" });
    for (const [o, id] of created) ids.set(o, id);

    // Whole-state output encoding: original `order` + newly created nodes
    const afterOrder = [...order, ...created.keys()];
    const afterIdx = new Map(afterOrder.map((o, i) => [o, i]));
    const encAfter = (v) => ({ ref: isObject(v) ? afterIdx.get(v) : -1 });
    const outPair = {
      pair: [
        afterOrder.map((o) => o.val),
        {
          pair: [
            afterOrder.map((o) => encAfter(o.next)),
            afterOrder.map((o) => encAfter(o.prev)),
          ],
        },
      ],
    };
    const outRet = isObject(returned) ? encAfter(returned) : null;

    calls.push({
      callLabel: label,
      contextSensitiveID: "generated",
      receiverObject: ids.get(receiver),
      methodName: name,
      operations: ops,
      arguments: args.map((a) => (isObject(a) ? ids.get(a) : a)),
      argumentTypes: args.map((a) => (isObject(a) ? "Ptr" : "Int")),
      argumentNames: args.map((_, i) => `arg${i}`),
      methodParamNames: methods[name].params,
      receiverClassName: CLASS,
      precondGraph: { nodes: [], edges: [] },
      actualGraph: { nodes: [], edges: [] },
      idMapping: {},
    });
    cases.push({
      callLabel: label,
      contextSensitiveID: "generated",
      objects,
      values,
      arguments: encodedArgs,
    });
    wholeExamples.push({ input: wsInput, pairOut: outPair, retOut: outRet });
  });

  const req = {
    method_calls: calls,
    vis_graph: visGraph,
    validation: {
      version: 3,
      classes: [{ name: CLASS, source: classSource(name, false), instance: { prev: null, next: null, val: { undefined: true } } }],
      cases,
    },
  };
  return { req, wholeExamples };
}

function makeWholeTask(methodName, kind, wholeExamples, withNth, withRec) {
  const m = methods[methodName];
  const explicitArgNames = m.argKinds.map((_, i) => `arg${i}`);
  const explicitArgTypes = m.argKinds.map((k) => (k === "Ref" ? "Ref[Object[DLNode]]" : "Int"));
  const inputNames = ["thisRef", "nodeHeap", "valHeap", "nextHeap", "prevHeap", ...explicitArgNames];
  const inputTypes = [
    "Ref[Object[DLNode]]",
    "List[Object[DLNode]]",
    "List[Int]",
    "List[Ref[Object[DLNode]]]",
    "List[Ref[Object[DLNode]]]",
    ...explicitArgTypes,
  ];
  const returnType =
    kind === "returnRef"
      ? "Ref[Object[DLNode]]"
      : "Pair[List[Int],Pair[List[Ref[Object[DLNode]]],List[Ref[Object[DLNode]]]]]";
  const signature = {
    inputNames,
    inputTypes,
    returnType,
    ...(withRec ? { recursiveInvariantArgNames: ["nodeHeap", "valHeap", "nextHeap", "prevHeap"] } : {}),
  };
  return {
    name: `${methodName}-${kind}`,
    method: methodName,
    problemKind: kind,
    category: "classes",
    classes: [
      {
        name: "DLNode",
        fields: {
          val: "Ref[Int]",
          next: "Ref[Object[DLNode]]",
          prev: "Ref[Object[DLNode]]",
        },
      },
    ],
    signature,
    autoClassFieldComponents: true,
    exposeClassComponents: false,
    strictFieldAccess: true,
    ...(withRec
      ? {
          refsynMeta: {
            thisRefName: "thisRef",
            classHeapName: "nodeHeap",
            valueFields: ["val"],
            pointerFields: ["next", "prev"],
            boolFields: [],
            explicitArgs: m.argKinds.map((k, i) => ({
              name: `arg${i}`,
              taskType: k === "Ref" ? "Ref[Object[DLNode]]" : "Int",
            })),
          },
        }
      : {}),
    components: baseComponents(withNth),
    examples: wholeExamples.map((ex) => [ex.input, kind === "returnRef" ? ex.retOut : ex.pairOut]),
  };
}

const reqDir = path.join(here, "requests");
fs.mkdirSync(reqDir, { recursive: true });

const sets = {
  tasks_strict_w: { withNth: false, withRec: false, tasks: [] },
  tasks_strict_wr: { withNth: false, withRec: true, tasks: [] },
  tasks_with_nth_w: { withNth: true, withRec: false, tasks: [] },
  tasks_with_nth_wr: { withNth: true, withRec: true, tasks: [] },
};

for (const methodName of METHOD_ORDER) {
  const { req, wholeExamples } = runScenario(methodName);
  fs.writeFileSync(path.join(reqDir, `${methodName}.json`), JSON.stringify(req, null, 2) + "\n", "utf8");
  for (const cfg of Object.values(sets)) {
    if (methods[methodName].returnsRef) {
      cfg.tasks.push(makeWholeTask(methodName, "returnRef", wholeExamples, cfg.withNth, cfg.withRec));
    }
    cfg.tasks.push(makeWholeTask(methodName, "env", wholeExamples, cfg.withNth, cfg.withRec));
  }
}

for (const [fname, cfg] of Object.entries(sets)) {
  fs.writeFileSync(path.join(here, `${fname}.json`), JSON.stringify(cfg.tasks, null, 1) + "\n", "utf8");
  console.log(`${fname}.json: ${cfg.tasks.length} tasks (${cfg.tasks.map((t) => t.name).join(", ")})`);
}
