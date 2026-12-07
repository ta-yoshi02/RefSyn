// Evaluates minimal-heap Whole-State PBE results (minimal_results.jsonl) against all unseen held-out
// DLNode inputs under both default and roots-first heap orders, and summarizes per-config/per-method stats.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { recursiveImpl } from "../../../../external/escher-ts/dist/components/component.js";
import { equalTermValue } from "../../../../external/escher-ts/dist/types/value.js";
import { executeTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { withoutHeapEquality, reachableCountCompare, scalarArgsCompare } from "../2026-11-30-whole-state-field-readers-strict/adapter_copy.mjs";
import { METHOD_ORDER, classSource, heldOutCases } from "../2026-12-07-dll-whole-state-baseline/programs.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const baseDir = path.resolve(here, "../2026-12-07-dll-whole-state-baseline");
const UNUSED_LIST_COMPS = new Set(["head", "tail", "cons", "nil", "concat"]);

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
  spec.components = spec.components.filter((c) => !UNUSED_LIST_COMPS.has(c.name));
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

const lines = fs.readFileSync(path.join(here, "minimal_results.jsonl"), "utf8").split("\n").filter((l) => l.trim());
const summary = [];
for (const line of lines) {
  const row = JSON.parse(line);
  const held = row.success ? evalWholeRow(row) : null;
  const genOk =
    held !== null &&
    held.default.agree === held.default.total &&
    held["roots-first"].agree === held["roots-first"].total;
  summary.push({
    side: row.side,
    compSet: row.compSet,
    variant: row.variant,
    budget: row.budget,
    method: row.method,
    trainOk: row.success,
    genOk,
    ms: row.ms,
    rows: (row.rows || []).map((r) => ({
      problem: r.problem,
      success: r.success,
      ms: Math.round(r.ms),
      maxReachedLevel: r.maxReachedLevel,
      totalProductsEvaluated: r.totalProductsEvaluated,
      cost: r.cost,
      level: r.level,
      term: r.term,
    })),
    heldout: held,
  });
}

fs.writeFileSync(path.join(here, "minimal_heldout_results.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");

for (const cfg of ["strict-no-nth:W", "strict-no-nth:WR", "with-nth:W", "with-nth:WR"]) {
  for (const b of ["a", "b"]) {
    const sub = summary.filter((s) => s.side === cfg && s.budget === b);
    const trainCnt = sub.filter((s) => s.trainOk).length;
    const genCnt = sub.filter((s) => s.genOk).length;
    const okNames = sub.filter((s) => s.trainOk).map((s) => `${s.method}(${s.genOk ? "GEN" : `${s.heldout.default.agree}/${s.heldout.default.total},${s.heldout["roots-first"].agree}/${s.heldout["roots-first"].total}`})`);
    console.log(`${cfg.padEnd(16)} b=${b}: train=${trainCnt}/10 gen=${genCnt}/10  [${okNames.join(", ")}]`);
  }
}

console.log("\n=== Per-method best across 8 configs ===");
for (const m of METHOD_ORDER) {
  const sub = summary.filter((s) => s.method === m);
  const bestGen = sub.filter((s) => s.genOk);
  const envFails = sub.flatMap((s) => s.rows.filter((r) => r.problem === `${m}-env` && !r.success));
  const maxLvl = envFails.length ? Math.max(...envFails.map((r) => r.maxReachedLevel)) : null;
  const maxProd = envFails.length ? Math.max(...envFails.map((r) => r.totalProductsEvaluated)) : null;
  console.log(
    `${m.padEnd(15)} gen=${bestGen.length}/8 configs [${bestGen.map((s) => `${s.side}:${s.budget}`).join(", ")}]  failMaxLvl=${maxLvl} failMaxProd=${maxProd}`,
  );
}
