// ../2026-11-24-whole-state-baseline-current/check_witnesses.mjs と ../2026-11-24-paper-four-more/whole-state/check_witnesses.mjs の
// 写し。式の一覧を9メソッド分にまとめ、1歩先の参照を gOf で求める形を加え、必要レベルに総コストの条件を加えた。
// 手書きの全状態変換の式が、現在の部品集合（tasks.json / tasks_rec.json）で
//  (1) 型が合い、(2) 保存した入出力例をすべて満たすかを確かめ、(3) コストを数える。合成はしない。
// 型検査は ../2026-10-30-baseline-recheck/typecheck_witnesses.mjs と同じ単一化による。
// 実行は合成器と同じ評価器：再帰のない式は executeTerm、再帰する式はアダプターと同じ recursiveImpl
// （尺度は synthesizeWithMeasures が試すもののうち、式の再帰呼出しが従うもの）。
// コスト：変数・定数・部品の適用はそれぞれ1、if は1（escher-ts の goal-search の ifCost）。
// 「必要レベル」は、if の各部分（条件・then・else の非 if 部分）のコストの最大値。AscendRec は
// レベル L で部分のコスト ≤ L、全体 ≤ searchSizeFactor × L の if 式を組むので、if を含む式の発見には
// 少なくともこのレベルが要る（推定。escher-ts の探索順までは再現しない）。
// 使い方（リポジトリのルートで）：node <this> > witnesses.json
import { readFileSync } from "node:fs";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { recursiveImpl } from "../../../../external/escher-ts/dist/components/component.js";
import { executeTerm, showTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { showType, shiftId, unify, TypeSubst } from "../../../../external/escher-ts/dist/types/type.js";
import { equalTermValue } from "../../../../external/escher-ts/dist/types/value.js";
import { withoutHeapEquality, reachableCountCompare } from "./adapter_copy.mjs";

const D = "docs/evaluation_cases/reruns/2026-11-30-whole-state-field-readers-strict";
const tasks = JSON.parse(readFileSync(`${D}/tasks_rec.json`, "utf8"));

const v = (name) => ({ kind: "var", name });
const c = (name, ...args) => ({ kind: "component", name, args });
const iff = (condition, thenBranch, elseBranch) => ({ kind: "if", condition, thenBranch, elseBranch });
const zero = c("zero");
const num = (k) => (k === 0 ? zero : c("inc", num(k - 1)));
const T = v("thisRef"), N = v("nodeHeap"), F = v("fHeap"), G = v("gHeap");
const nth = (from, k) => c("nthNextRef", from, N, G, k);
const appendAtEnd = (heap, value, len = c("length", heap)) => c("insert", heap, len, value);
const nullRef = nth(T, c("length", N)); // 長さ分たどると必ず null（元の手書きの式と同じ作り方）

const W = {};
const A0 = v("arg0");
const gOf = (x) => c("gOf", x, N, G);
// 1歩先の参照：元の記録の形（nthNextRef に 1 を渡す、コスト6）と、フィールド読取り部品の形（gOf、コスト4）
const NEXT = { nth: nth(T, num(1)), gOf: gOf(T) };
// --- 論文の5メソッド（../2026-11-24-whole-state-baseline-current/check_witnesses.mjs と同じ式） ---
W["setAt"] = { task: "setAt-fixed-env-pair", form: "一般", term: c("pairHeap", c("storeAtRef", F, nth(T, v("arg0")), v("arg1")), G) };
W["prepend"] = { task: "prepend-fixed-env-pair", form: "一般", term: c("pairHeap", appendAtEnd(F, v("arg0")), appendAtEnd(G, T)) };
W["prepend.return"] = { task: "prepend-fixed-returnRef", form: "一般", term: c("freshRefFromHeap", N) };
const insG = (len) => appendAtEnd(c("storeAtRef", G, nth(T, v("arg0")), c("freshRefFromHeap", N)), nth(T, c("inc", v("arg0"))), len);
W["insert"] = { task: "insert-fixed-env-pair", form: "一般", term: c("pairHeap", appendAtEnd(F, v("arg1")), insG(c("length", G))) };
const lastClosed = nth(T, c("dec", c("length", N)));
const appG = (last, len) => appendAtEnd(c("storeAtRef", G, last, c("freshRefFromHeap", N)), nullRef, len);
W["append"] = { task: "append-fixed-env-pair", form: "閉じたヒープのみ", term: c("pairHeap", appendAtEnd(F, v("arg0")), appG(lastClosed, c("length", G))) };
for (const [k, next] of Object.entries(NEXT)) {
  const self = (name, ...rest) => c(name, next, N, F, G, ...rest);
  W[`append.rec.${k}`] = {
    task: "append-fixed-env-pair", form: `一般（再帰、1歩先は ${k}）`, recursive: true,
    term: iff(c("isNull", next), c("pairHeap", appendAtEnd(F, v("arg0")), appendAtEnd(c("storeAtRef", G, T, c("freshRefFromHeap", N)), next, c("length", G))), self("append-fixed-env-pair", v("arg0"))),
  };
  const next2 = k === "nth" ? nth(T, num(2)) : gOf(gOf(T));
  W[`popBack.rec.${k}`] = {
    task: "popBack-fixed-env-pair", form: `一般（再帰、1歩先は ${k}）`, recursive: true,
    term: iff(c("isNull", next2), c("pairHeap", F, c("storeAtRef", G, T, next2)), self("popBack-fixed-env-pair")),
  };
  // --- 追加の4メソッド（../2026-11-24-paper-four-more/whole-state/check_witnesses.mjs と同じ式） ---
  W[`popFront.return.${k}`] = { task: "popFront-returnRef", form: `一般（1歩先は ${k}）`, term: next };
  W[`concat.rec.${k}`] = {
    task: "concat-env-pair", form: `一般（再帰、1歩先は ${k}）`, recursive: true,
    term: iff(c("isNull", next), c("pairHeap", F, c("storeAtRef", G, T, A0)), self("concat-env-pair", A0)),
  };
}
W["popFront"] = { task: "popFront-env-pair", form: "一般", term: c("pairHeap", F, c("storeAtRef", G, T, nullRef)) };
W["removeAfter"] = { task: "removeAfter-env-pair", form: "一般", term: c("pairHeap", F, c("storeAtRef", G, nth(T, A0), nth(T, c("inc", c("inc", A0))))) };
const nA = nth(T, A0), nB = nth(T, c("inc", A0)), nC = nth(T, c("inc", c("inc", A0))), nD = nth(T, c("inc", c("inc", c("inc", A0))));
W["swapAfter"] = { task: "swapAfter-env-pair", form: "一般", term: c("pairHeap", F, c("storeAtRef", c("storeAtRef", c("storeAtRef", G, nA, nC), nB, nD), nC, nB)) };

const cost = (t) => (t.kind === "var" ? 1 : t.kind === "if" ? 1 + cost(t.condition) + cost(t.thenBranch) + cost(t.elseBranch) : 1 + t.args.reduce((s, a) => s + cost(a), 0));
const parts = (t) => (t.kind === "if" ? Math.max(cost(t.condition), parts(t.thenBranch), parts(t.elseBranch)) : cost(t));
// 必要レベル：if の各部分のコストの最大値と、総コストを searchSizeFactor（3）で割って切り上げた値のうち大きい方。
const level = (t) => (t.kind === "if" ? Math.max(parts(t), Math.ceil(cost(t) / 3)) : cost(t));

const check = (job, term) => {
  let subst = TypeSubst.empty;
  let fresh = 1000;
  const errors = [];
  const infer = (t) => {
    if (t.kind === "var") return job.inputTypes[job.inputNames.indexOf(t.name)];
    if (t.kind === "if") {
      const ct = infer(t.condition);
      const a = infer(t.thenBranch), b = infer(t.elseBranch);
      const s1 = unify(subst.apply(ct), parseBool);
      if (s1 === null) errors.push("if condition not Bool"); else subst = subst.compose(s1);
      const s2 = unify(subst.apply(a), subst.apply(b));
      if (s2 === null) errors.push("if branches differ"); else subst = subst.compose(s2);
      return a;
    }
    const impl = t.name === job.functionName ? { inputTypes: job.inputTypes, returnType: job.returnType } : job.env.get(t.name);
    if (impl === undefined) { errors.push(`unknown component ${t.name}`); return null; }
    const shift = fresh; fresh += 100;
    const params = impl.inputTypes.map((ty) => shiftId(ty, shift));
    t.args.forEach((arg, i) => {
      const actual = infer(arg);
      if (actual === null) return;
      const s = unify(subst.apply(params[i]), subst.apply(actual));
      if (s === null) errors.push(`${t.name} argument ${i + 1}: expected ${showType(subst.apply(params[i]))}, got ${showType(subst.apply(actual))}`);
      else subst = subst.compose(s);
    });
    return shiftId(impl.returnType, shift);
  };
  const ty = infer(term);
  const s = unify(subst.apply(ty), job.returnType);
  if (s === null) errors.push(`result: expected ${showType(job.returnType)}, got ${showType(subst.apply(ty))}`);
  return errors;
};
let parseBool;

const out = [];
for (const [key, w] of Object.entries(W)) {
  const raw = tasks.find((t) => t.name === w.task);
  const job = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(raw))));
  parseBool = job.env.get("isNull").returnType;
  const errors = check(job, w.term);
  let results;
  if (w.recursive) {
    const meta = raw.refsynMeta;
    const compare = reachableCountCompare(job.inputNames.indexOf(meta.thisRefName), job.inputNames.indexOf(meta.classHeapName), job.recursiveInvariantArgIndices, meta.pointerFields);
    const signature = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };
    const impl = recursiveImpl(signature, job.env, compare, w.term, { enforceDecreasingMeasure: true, invariantArgIndices: job.recursiveInvariantArgIndices });
    results = job.examples.map(([args, expected]) => equalTermValue(impl.executeEfficient(args), expected));
  } else {
    results = job.examples.map(([args, expected]) => {
      const varMap = (n) => args[job.inputNames.indexOf(n)];
      return equalTermValue(executeTerm(varMap, job.env, w.term), expected);
    });
  }
  out.push({ key, task: w.task, form: w.form, recursive: !!w.recursive, witness: showTerm(w.term), cost: cost(w.term), level_needed: level(w.term), well_typed: errors.length === 0, errors, examples: results.length, all_examples_match: results.every(Boolean), example_results: results });
}
console.log(JSON.stringify({ invariantArgIndicesNote: "tasks_rec.json の recursiveInvariantArgNames = nodeHeap, fHeap, gHeap", witnesses: out }, null, 1));
for (const r of out) console.error(`${r.key.padEnd(18)} cost ${String(r.cost).padStart(2)} level ${String(r.level_needed).padStart(2)} typed ${r.well_typed} match ${r.example_results.map((b) => (b ? 1 : 0)).join("")}  ${r.errors.join("; ")}`);
