// Evaluates ALL synthesized Whole-State PBE expressions and MOLD methods in results.jsonl
// on unseen held-out DLNode inputs from programs.mjs, under both default and roots-first heap orders.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { recursiveImpl } from "../../../../external/escher-ts/dist/components/component.js";
import { equalTermValue } from "../../../../external/escher-ts/dist/types/value.js";
import { executeTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { withoutHeapEquality, reachableCountCompare, scalarArgsCompare } from "../2026-11-30-whole-state-field-readers-strict/adapter_copy.mjs";
import { classSource, heldOutCases, methods } from "../2026-12-07-dll-whole-state-baseline/programs.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const baseDir = path.resolve(here, "../2026-12-07-dll-whole-state-baseline");
const taskSets = {
  "strict-no-nth:W": JSON.parse(fs.readFileSync(path.join(baseDir, "tasks_strict_w.json"), "utf8")),
  "strict-no-nth:WR": JSON.parse(fs.readFileSync(path.join(baseDir, "tasks_strict_wr.json"), "utf8")),
  "with-nth:W": JSON.parse(fs.readFileSync(path.join(baseDir, "tasks_with_nth_w.json"), "utf8")),
  "with-nth:WR": JSON.parse(fs.readFileSync(path.join(baseDir, "tasks_with_nth_wr.json"), "utf8")),
};

const heapOrder = (receiver, args, roots, orderMode) => {
  const order = [];
  const seen = new Set();
  const visit = (n) => {
    const q = [n];
    while (q.length > 0) {
      const cur = q.shift();
      if (cur === null || cur === undefined || typeof cur !== "object" || seen.has(cur)) continue;
      seen.add(cur);
      order.push(cur);
      q.push(cur.next, cur.prev);
    }
  };
  visit(receiver);
  if (orderMode === "roots-first") {
    for (const k of Object.keys(roots)) visit(roots[k]);
    for (const a of args) visit(a);
  } else {
    for (const a of args) visit(a);
    for (const k of Object.keys(roots)) visit(roots[k]);
  }
  return order;
};

const encodeState = (nodes, receiver, args) => {
  const enc = (n) => ({ ref: n === null || n === undefined ? -1 : nodes.indexOf(n) });
  const valHeap = nodes.map((n) => n.val);
  const nextHeap = nodes.map((n) => enc(n.next));
  const prevHeap = nodes.map((n) => enc(n.prev));
  const nodeHeap = nodes.map((_, i) => ({
    object: { className: "DLNode", fields: { val: { ref: i }, next: nextHeap[i], prev: prevHeap[i] } },
  }));
  return [
    enc(receiver),
    nodeHeap,
    valHeap,
    nextHeap,
    prevHeap,
    ...args.map((a) => (a !== null && typeof a === "object" ? enc(a) : a)),
  ];
};

const evalWholeTerm = (raw, probRow, input, expected) => {
  const { evaluationMethod: _m, ...spec } = raw;
  const job = withoutHeapEquality(
    prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify({ ...spec, examples: [[input, expected]] }))),
  );
  const [args, want] = job.examples[0];
  try {
    let actual;
    if (probRow.recursive) {
      const meta = raw.refsynMeta;
      const compare =
        probRow.measure === "scalar-args"
          ? scalarArgsCompare(
              meta.explicitArgs.map((a) => job.inputNames.indexOf(a.name)),
              job.recursiveInvariantArgIndices,
            )
          : reachableCountCompare(
              job.inputNames.indexOf(meta.thisRefName),
              job.inputNames.indexOf(meta.classHeapName),
              job.recursiveInvariantArgIndices,
              probRow.measure ?? ["next"],
            );
      const signature = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };
      actual = recursiveImpl(signature, job.env, compare, probRow.bodyAst, {
        enforceDecreasingMeasure: true,
        invariantArgIndices: job.recursiveInvariantArgIndices,
      }).executeEfficient(args);
    } else {
      actual = executeTerm((n) => args[job.inputNames.indexOf(n)], job.env, probRow.bodyAst);
    }
    return equalTermValue(actual, want);
  } catch (_e) {
    return false;
  }
};

const evalWholeRow = (row) => {
  const method = row.method;
  const tasks = taskSets[`${row.compSet}:${row.variant}`];
  const RefDLNode = new Function(`${classSource(method)}\nreturn DLNode;`)();
  const hcases = heldOutCases(method);
  const out = {};
  for (const orderMode of ["default", "roots-first"]) {
    let agree = 0;
    const failures = [];
    for (const hc of hcases) {
      const before = hc.build({ DLNode: RefDLNode });
      const nodes = heapOrder(before.receiver, before.args, before.roots, orderMode);
      const input = encodeState(nodes, before.receiver, before.args);
      const returned = before.receiver[method](...before.args);
      const after = [...nodes];
      for (const n of heapOrder(returned ?? null, [], { r: before.receiver, ...before.roots }, orderMode)) {
        if (!after.includes(n)) after.push(n);
      }
      const enc = (n) => ({ ref: n === null || n === undefined ? -1 : after.indexOf(n) });
      const pairOut = {
        pair: [
          after.map((n) => n.val),
          { pair: [after.map((n) => enc(n.next)), after.map((n) => enc(n.prev))] },
        ],
      };
      const retOut = returned === undefined || returned === null ? null : enc(returned);

      let ok = true;
      for (const p of row.rows) {
        const raw = tasks.find((t) => t.name === p.problem);
        const want = p.problemKind === "returnRef" ? retOut : pairOut;
        if (!evalWholeTerm(raw, p, input, want)) {
          ok = false;
          break;
        }
      }
      if (ok) agree += 1;
      else if (failures.length < 5) failures.push(hc.name);
    }
    out[orderMode] = { agree, total: hcases.length, failures };
  }
  return out;
};

const arrDL = (h, limit = 100) => {
  const fwd = [];
  let c = h;
  let tail = null;
  let k = 0;
  while (c !== null && c !== undefined) {
    k += 1;
    if (k > limit) throw new Error("cycle in fwd");
    fwd.push(c.val);
    tail = c;
    c = c.next;
  }
  const bwd = [];
  c = tail;
  k = 0;
  while (c !== null && c !== undefined) {
    k += 1;
    if (k > limit) throw new Error("cycle in bwd");
    bwd.push(c.val);
    c = c.prev;
  }
  if (JSON.stringify(fwd.slice().reverse()) !== JSON.stringify(bwd)) {
    throw new Error(`broken DLNode links fwd=${JSON.stringify(fwd)} bwd=${JSON.stringify(bwd)}`);
  }
  return fwd;
};

const evalMoldRow = (row) => {
  const method = row.method;
  const RefDLNode = new Function(`${classSource(method)}\nreturn DLNode;`)();
  const synSrc = `class DLNode {\n  constructor() { this.val = 0; this.prev = null; this.next = null; }\n${row.composed_method_code}\n${(row.helpers || []).join("\n")}\n}`;
  const SynthDLNode = vm.runInNewContext(`${synSrc}\nDLNode;`, {}, { timeout: 500 });
  const hcases = heldOutCases(method);
  let agree = 0;
  const failures = [];
  for (const hc of hcases) {
    const rb = hc.build({ DLNode: RefDLNode });
    const rRet = rb.receiver[method](...rb.args);
    const checkHead = method !== "prepend" && method !== "popFront";
    const wantHead = checkHead ? arrDL(rb.receiver) : null;
    const wantRet = methods[method].returnsRef ? arrDL(rRet) : null;

    const sb = hc.build({ DLNode: SynthDLNode });
    try {
      const box = { recv: sb.receiver, args: sb.args, method, ret: null };
      vm.runInNewContext("ret = recv[method](...args);", box, { timeout: 500 });
      let ok = true;
      let diagHead = null;
      if (checkHead) {
        const synHead = arrDL(sb.receiver);
        diagHead = synHead;
        ok = ok && JSON.stringify(synHead) === JSON.stringify(wantHead);
      }
      if (method === "popFront") {
        ok = ok && sb.receiver.next === null;
      }
      if (methods[method].returnsRef) {
        const synRet = arrDL(box.ret);
        ok = ok && JSON.stringify(synRet) === JSON.stringify(wantRet) && box.ret !== null && box.ret.prev === null;
      }
      if (ok) agree += 1;
      else if (failures.length < 5) failures.push(`${hc.name}: got head=${JSON.stringify(diagHead)}`);
    } catch (e) {
      if (failures.length < 5) failures.push(`${hc.name}: ${String(e?.message ?? e)}`);
    }
  }
  return { default: { agree, total: hcases.length, failures } };
};

const lines = fs.readFileSync(path.join(here, "results.jsonl"), "utf8").split("\n").filter((l) => l.trim());
const summary = [];
for (const line of lines) {
  const row = JSON.parse(line);
  if (!row.success) continue;
  const held = row.side.startsWith("MOLD") ? evalMoldRow(row) : evalWholeRow(row);
  summary.push({
    side: row.side,
    compSet: row.compSet ?? null,
    variant: row.variant ?? null,
    budget: row.budget,
    method: row.method,
    heldout: held,
  });
}

fs.writeFileSync(path.join(here, "heldout_results.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
for (const s of summary) {
  const d = s.heldout.default;
  const rf = s.heldout["roots-first"];
  console.log(
    `${s.side.padEnd(14)} b=${s.budget} ${s.method.padEnd(15)} def=${d.agree}/${d.total}${rf ? ` rf=${rf.agree}/${rf.total}` : ""}`,
  );
}
