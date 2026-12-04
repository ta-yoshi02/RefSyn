// 全状態変換PBEが得た式を、RQ2 と同じ評価入力（論文第6.1節）で実行し、参照実装の結果と比べる。合成はしない。
//
// 式：../2026-11-29-whole-state-field-readers/results.jsonl（部品をそろえた本測定）と
//     ../2026-11-24-whole-state-baseline-current/results.jsonl・../2026-11-24-paper-four-more/whole-state/results.jsonl
//     （前回）で得られた式を、ここに手で書き写した。書き写しが正しいことは、showTerm の文字列が記録と一致することで確かめる。
// 評価入力：論文の5メソッドは ../2026-11-18-recursion-check/paper-five/counterexamples/heldout.mjs、
//           追加の4メソッドは ../2026-11-24-paper-four-more/refs/<method>.mjs（どちらも MOLD の RQ2 の評価に使ったもの）。
// 符号化：課題（../2026-11-29-whole-state-field-readers/tasks*.json）と同じ。ヒープのオブジェクトの順は、
//         受け手からたどれるもの、引数からたどれるもの、その他の根（評価入力の roots の順）からたどれるもの、の順。
//         Kanon の validation case の objects の順（受け手から到達できるもの、引数、その他）に合わせた。
// 期待値：参照実装を同じ入力で実行した事後状態（全オブジェクトの val と next、新しいオブジェクトは末尾に追加）と返り値を、
//         同じ符号化にしたもの。比較は escher-ts の equalTermValue（課題の入出力例の照合と同じ）。
// 確認：手書きの一般的な式（check_witnesses.mjs と同じもの）がすべての入力で一致し、閉じたヒープを仮定する append の式が
//       一部の入力で誤ることを、同じ手順で確かめる。
// 使い方（リポジトリのルートで）：node <this> > results.json
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { recursiveImpl } from "../../../../external/escher-ts/dist/components/component.js";
import { executeTerm, showTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { equalTermValue } from "../../../../external/escher-ts/dist/types/value.js";
import { withoutHeapEquality, reachableCountCompare } from "../2026-11-24-whole-state-baseline-current/adapter_copy.mjs";

const R = "docs/evaluation_cases/reruns";
const tasks = JSON.parse(readFileSync(`${R}/2026-11-29-whole-state-field-readers/tasks_rec.json`, "utf8"));
const FIVE = ["setAt", "append", "prepend", "insert", "popBack"];
const PAIR = { setAt: "setAt-fixed-env-pair", append: "append-fixed-env-pair", prepend: "prepend-fixed-env-pair", insert: "insert-fixed-env-pair", popBack: "popBack-fixed-env-pair", popFront: "popFront-env-pair", removeAfter: "removeAfter-env-pair", concat: "concat-env-pair", swapAfter: "swapAfter-env-pair" };
const RET = { prepend: "prepend-fixed-returnRef", popFront: "popFront-returnRef" };

// ---- 式 ----
const v = (name) => ({ kind: "var", name });
const c = (name, ...args) => ({ kind: "component", name, args });
const iff = (condition, thenBranch, elseBranch) => ({ kind: "if", condition, thenBranch, elseBranch });
const zero = c("zero"); const num = (k) => (k === 0 ? zero : c("inc", num(k - 1)));
const T = v("thisRef"), N = v("nodeHeap"), F = v("fHeap"), G = v("gHeap"), A0 = v("arg0"), A1 = v("arg1");
const nth = (from, k) => c("nthNextRef", from, N, G, k);
const gOf = (x, heap = G) => c("gOf", x, N, heap);
const hd = (x) => c("head", x), tl = (x) => c("tail", x);
const appendAtEnd = (heap, value, len = c("length", heap)) => c("insert", heap, len, value);
const nullRef = nth(T, c("length", N));

// 全状態変換PBEが得た式（record：記録の文字列。書き写しの照合に使う）
const FOUND = [
  { run: "field-readers", budget: "a,b", method: "setAt", pair: c("pairHeap", c("storeAtRef", F, nth(T, A0), A1), G),
    record: "pairHeap(storeAtRef(@fHeap, nthNextRef(@thisRef, @nodeHeap, @gHeap, @arg0), @arg1), @gHeap)" },
  { run: "field-readers", budget: "a,b", method: "prepend", pair: c("pairHeap", c("insert", F, A0, A0), c("insert", G, A0, T)), ret: c("freshRefFromHeap", N),
    record: "pairHeap(insert(@fHeap, @arg0, @arg0), insert(@gHeap, @arg0, @thisRef))", recordRet: "freshRefFromHeap(@nodeHeap)" },
  { run: "field-readers", budget: "a,b", method: "popBack",
    pair: iff(c("isNull", hd(tl(tl(G)))), c("pairHeap", F, c("storeAtRef", G, hd(G), hd(tl(tl(G))))), c("pairHeap", F, c("storeAtRef", G, hd(tl(G)), gOf(T, c("nil"))))),
    record: "if isNull(head(tail(tail(@gHeap)))) then pairHeap(@fHeap, storeAtRef(@gHeap, head(@gHeap), head(tail(tail(@gHeap))))) else pairHeap(@fHeap, storeAtRef(@gHeap, head(tail(@gHeap)), gOf(@thisRef, @nodeHeap, nil())))" },
  { run: "previous", budget: "b", method: "popBack",
    pair: iff(c("isNull", hd(tl(tl(G)))), c("pairHeap", F, c("storeAtRef", G, hd(G), hd(tl(tl(G))))), c("pairHeap", F, c("storeAtRef", G, hd(tl(G)), hd(tl(tl(tl(G))))))),
    record: "if isNull(head(tail(tail(@gHeap)))) then pairHeap(@fHeap, storeAtRef(@gHeap, head(@gHeap), head(tail(tail(@gHeap))))) else pairHeap(@fHeap, storeAtRef(@gHeap, head(tail(@gHeap)), head(tail(tail(tail(@gHeap))))))" },
  { run: "field-readers", budget: "a,b", method: "popFront", pair: c("pairHeap", F, tl(tl(tl(c("concat", G, tl(G)))))), ret: hd(G),
    record: "pairHeap(@fHeap, tail(tail(tail(concat(@gHeap, tail(@gHeap))))))", recordRet: "head(@gHeap)" },
  { run: "field-readers", budget: "a,b", method: "concat", pair: c("pairHeap", F, tl(c("storeAtRef", c("cons", T, G), A0, A0))),
    record: "pairHeap(@fHeap, tail(storeAtRef(cons(@thisRef, @gHeap), @arg0, @arg0)))" },
];

// 手書きの一般的な式（手順の確認用。check_witnesses.mjs と同じ）
const self = (name, ...rest) => c(name, gOf(T), N, F, G, ...rest);
const insG = appendAtEnd(c("storeAtRef", G, nth(T, A0), c("freshRefFromHeap", N)), nth(T, c("inc", A0)), c("length", G));
const nA = nth(T, A0), nB = nth(T, c("inc", A0)), nC = nth(T, c("inc", c("inc", A0))), nD = nth(T, c("inc", c("inc", c("inc", A0))));
const WITNESSES = [
  { method: "setAt", pair: c("pairHeap", c("storeAtRef", F, nth(T, A0), A1), G) },
  { method: "prepend", pair: c("pairHeap", appendAtEnd(F, A0), appendAtEnd(G, T)), ret: c("freshRefFromHeap", N) },
  { method: "insert", pair: c("pairHeap", appendAtEnd(F, A1), insG) },
  { method: "append", rec: true, pair: iff(c("isNull", gOf(T)), c("pairHeap", appendAtEnd(F, A0), appendAtEnd(c("storeAtRef", G, T, c("freshRefFromHeap", N)), gOf(T), c("length", G))), self(PAIR.append, A0)) },
  { method: "append", label: "closed-heap (expected to fail on some inputs)", pair: c("pairHeap", appendAtEnd(F, A0), appendAtEnd(c("storeAtRef", G, nth(T, c("dec", c("length", N))), c("freshRefFromHeap", N)), nullRef, c("length", G))) },
  { method: "popBack", rec: true, pair: iff(c("isNull", gOf(gOf(T))), c("pairHeap", F, c("storeAtRef", G, T, gOf(gOf(T)))), self(PAIR.popBack)) },
  { method: "popFront", pair: c("pairHeap", F, c("storeAtRef", G, T, nullRef)), ret: gOf(T) },
  { method: "removeAfter", pair: c("pairHeap", F, c("storeAtRef", G, nth(T, A0), nth(T, c("inc", c("inc", A0))))) },
  { method: "concat", rec: true, pair: iff(c("isNull", gOf(T)), c("pairHeap", F, c("storeAtRef", G, T, A0)), self(PAIR.concat, A0)) },
  { method: "swapAfter", pair: c("pairHeap", F, c("storeAtRef", c("storeAtRef", c("storeAtRef", G, nA, nC), nB, nD), nC, nB)) },
];

// ---- 評価入力と参照実装 ----
const loadCases = async (method) => {
  if (FIVE.includes(method)) {
    process.env.REFERENCE = method;
    const m = await import(pathToFileURL(`${process.cwd()}/${R}/2026-11-18-recursion-check/paper-five/counterexamples/heldout.mjs`).href + `?m=${method}`);
    return { classSource: m.classSource, cases: m.cases };
  }
  const m = await import(pathToFileURL(`${process.cwd()}/${R}/2026-11-24-paper-four-more/refs/${method}.mjs`).href);
  return { classSource: m.classSource, cases: m.cases };
};

const heapOrder = (receiver, args, roots) => {
  const order = [], seen = new Set();
  const visit = (n) => { while (n !== null && n !== undefined && typeof n === "object" && !seen.has(n)) { seen.add(n); order.push(n); n = n.next; } };
  visit(receiver);
  // ORDER=roots-first は、引数より先にその他の根をたどる順（ヒープの並びへの依存を見るための対照）。
  if (process.env.ORDER === "roots-first") { for (const k of Object.keys(roots)) visit(roots[k]); for (const a of args) visit(a); }
  else { for (const a of args) visit(a); for (const k of Object.keys(roots)) visit(roots[k]); }
  return order;
};
const encodeState = (nodes, receiver, args) => {
  const enc = (n) => ({ ref: n === null || n === undefined ? -1 : nodes.indexOf(n) });
  const fHeap = nodes.map((n) => n.val), gHeap = nodes.map((n) => enc(n.next));
  const nodeHeap = nodes.map((_, i) => ({ object: { className: "Obj", fields: { f: { ref: i }, g: gHeap[i] } } }));
  return [enc(receiver), nodeHeap, fHeap, gHeap, ...args.map((a) => (a !== null && typeof a === "object" ? enc(a) : a))];
};

const jobFor = (taskName, input, output) => {
  const raw = tasks.find((t) => t.name === taskName);
  const { evaluationMethod: _m, ...spec } = raw;
  const job = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify({ ...spec, examples: [[input, output]] }))));
  return { raw, job };
};
const run = (taskName, term, recursive, input, output) => {
  const { raw, job } = jobFor(taskName, input, output);
  const [args, expected] = job.examples[0];
  let actual;
  try {
    if (recursive) {
      const meta = raw.refsynMeta;
      const compare = reachableCountCompare(job.inputNames.indexOf(meta.thisRefName), job.inputNames.indexOf(meta.classHeapName), job.recursiveInvariantArgIndices, meta.pointerFields);
      const signature = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };
      actual = recursiveImpl(signature, job.env, compare, term, { enforceDecreasingMeasure: true, invariantArgIndices: job.recursiveInvariantArgIndices }).executeEfficient(args);
    } else {
      actual = executeTerm((n) => args[job.inputNames.indexOf(n)], job.env, term);
    }
  } catch (e) { return false; }
  return equalTermValue(actual, expected);
};

const evaluate = async (entry) => {
  const { classSource, cases } = await loadCases(entry.method);
  const Node = new Function(`${classSource}\nreturn Node;`)();
  let agree = 0;
  const failures = [];
  for (const kase of cases) {
    const before = kase.build({ Node });
    const nodes = heapOrder(before.receiver, before.args, before.roots);
    const input = encodeState(nodes, before.receiver, before.args);
    const returned = before.receiver[entry.method](...before.args);
    const after = [...nodes];
    for (const n of heapOrder(returned ?? null, [], { r: before.receiver, ...before.roots })) if (!after.includes(n)) after.push(n);
    const enc = (n) => ({ ref: n === null || n === undefined ? -1 : after.indexOf(n) });
    const pairOut = { pair: [after.map((n) => n.val), after.map((n) => enc(n.next))] };
    let ok = run(PAIR[entry.method], entry.pair, !!entry.rec, input, pairOut);
    if (entry.ret) ok = ok && run(RET[entry.method], entry.ret, false, input, returned === undefined ? null : enc(returned));
    if (ok) agree += 1; else if (failures.length < 5) failures.push(kase.name);
  }
  return { agree, cases: cases.length, failures };
};

const out = { found: [], witnesses: [] };
for (const e of FOUND) {
  const transcribed = showTerm(e.pair) === e.record && (e.ret === undefined || showTerm(e.ret) === e.recordRet);
  if (!transcribed) { console.error(`transcription mismatch: ${e.method}\n  ${showTerm(e.pair)}\n  ${e.record}`); process.exit(2); }
  const r = await evaluate(e);
  out.found.push({ run: e.run, budget: e.budget, method: e.method, term: e.record, returnTerm: e.recordRet ?? null, ...r });
  console.error(`found   ${e.run.padEnd(13)} ${e.method.padEnd(12)} ${r.agree}/${r.cases}`);
}
for (const w of WITNESSES) {
  const r = await evaluate(w);
  out.witnesses.push({ method: w.method, label: w.label ?? "general", term: showTerm(w.pair), returnTerm: w.ret ? showTerm(w.ret) : null, ...r });
  console.error(`witness ${(w.label ?? "general").slice(0, 13).padEnd(13)} ${w.method.padEnd(12)} ${r.agree}/${r.cases}`);
}
console.log(JSON.stringify(out, null, 1));
