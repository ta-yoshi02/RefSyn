// ../../2026-11-24-whole-state-baseline-current/check_witnesses.mjs の写し（式の一覧だけを差し替えた）。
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
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { recursiveImpl } from "../../../../../external/escher-ts/dist/components/component.js";
import { executeTerm, showTerm } from "../../../../../external/escher-ts/dist/types/term.js";
import { showType, shiftId, unify, TypeSubst } from "../../../../../external/escher-ts/dist/types/type.js";
import { equalTermValue } from "../../../../../external/escher-ts/dist/types/value.js";
import { withoutHeapEquality, reachableCountCompare } from "./adapter_copy.mjs";

const D = "docs/evaluation_cases/reruns/2026-11-24-paper-four-more/whole-state";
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
const next = nth(T, num(1));
// --- 再帰を使わない式 ---
// popFront：this.next = null（null は length(nodeHeap) 回たどって作る）、返り値は this.next
W["popFront"] = { task: "popFront-env-pair", form: "一般", term: c("pairHeap", F, c("storeAtRef", G, T, nullRef)) };
W["popFront.return"] = { task: "popFront-returnRef", form: "一般", term: next };
// removeAfter：n_i.next = n_{i+2}
W["removeAfter"] = { task: "removeAfter-env-pair", form: "一般", term: c("pairHeap", F, c("storeAtRef", G, nth(T, A0), nth(T, c("inc", c("inc", A0))))) };
// swapAfter：a = n_i、b = n_{i+1}、c = n_{i+2}、c.next の元の値 = n_{i+3}。a.next = c、b.next = n_{i+3}、c.next = b
const nA = nth(T, A0), nB = nth(T, c("inc", A0)), nC = nth(T, c("inc", c("inc", A0))), nD = nth(T, c("inc", c("inc", c("inc", A0))));
W["swapAfter"] = { task: "swapAfter-env-pair", form: "一般", term: c("pairHeap", F, c("storeAtRef", c("storeAtRef", c("storeAtRef", G, nA, nC), nB, nD), nC, nB)) };
// concat：受け手のリストの末尾は再帰なしでは求められない（ヒープには other 側のリストもあるので
// dec(length(nodeHeap)) は受け手の長さではない）。実演の3件に合うだけの式（末尾の位置で分岐、過適合）を参考に置く。
const cat = (k) => c("pairHeap", F, c("storeAtRef", G, nth(T, num(k)), A0));
W["concat.fit"] = { task: "concat-env-pair", form: "過適合（実演の長さで分岐）", term: iff(c("isNull", next), cat(0), iff(c("isNull", nth(T, num(4))), cat(3), cat(5))) };
// --- 再帰（変種 WR）：自分自身を、受け手を next に進めて呼ぶ ---
const self = (name, ...rest) => c(name, next, N, F, G, ...rest);
W["concat.rec"] = {
  task: "concat-env-pair", form: "一般（再帰）", recursive: true,
  term: iff(c("isNull", next), c("pairHeap", F, c("storeAtRef", G, T, A0)), self("concat-env-pair", A0)),
};

const cost = (t) => (t.kind === "var" ? 1 : t.kind === "if" ? 1 + cost(t.condition) + cost(t.thenBranch) + cost(t.elseBranch) : 1 + t.args.reduce((s, a) => s + cost(a), 0));
const level = (t) => (t.kind === "if" ? Math.max(cost(t.condition), level(t.thenBranch), level(t.elseBranch)) : cost(t));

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
