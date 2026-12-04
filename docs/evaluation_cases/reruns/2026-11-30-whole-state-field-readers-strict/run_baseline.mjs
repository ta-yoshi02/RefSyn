// ../2026-11-24-whole-state-baseline-current/run_baseline.mjs の写し（D と PROBLEMS だけを変えた）。
// 全状態変換PBEの1試行：1メソッドの成否判定に使う課題（Pair、prepend は返り値も）を、MOLD の穴と同じ
// 探索の経路で解く。prepareJsonSynthesisJob → withoutHeapEquality → synthesizeWithMeasures
// （アダプターの写し adapter_copy.mjs。元ファイルの sha256 と一致しなければ止まる）。
//   変種 W  : tasks.json（refsynMeta なし → 尺度がないので再帰呼出しは受理されない）
//   変種 WR : tasks_rec.json（MOLD の穴と同じ尺度：g をたどって到達できる数、整数引数。ヒープ引数は不変）
// 予算 a = maxCost 20・尺度ごとに 2 s・factor 3（現在の既定値）、b = 32・15 s・3（論文の比較条件）。
// 使い方（リポジトリのルートで）：node <this> <W|WR> <a|b> <method>   → 標準出力に JSON
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { showTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { synthesizeWithMeasures, withoutHeapEquality } from "./adapter_copy.mjs";

const D = "docs/evaluation_cases/reruns/2026-11-30-whole-state-field-readers-strict";
const [variant, budget, method] = process.argv.slice(2);
const BUDGETS = { a: { maxCost: 20, timeoutMs: 2000, searchSizeFactor: 3 }, b: { maxCost: 32, timeoutMs: 15000, searchSizeFactor: 3 } };
const PROBLEMS = { setAt: ["setAt-fixed-env-pair"], append: ["append-fixed-env-pair"], prepend: ["prepend-fixed-env-pair", "prepend-fixed-returnRef"], insert: ["insert-fixed-env-pair"], popBack: ["popBack-fixed-env-pair"], popFront: ["popFront-env-pair", "popFront-returnRef"], removeAfter: ["removeAfter-env-pair"], concat: ["concat-env-pair"], swapAfter: ["swapAfter-env-pair"] };

const want = readFileSync(`${D}/adapter_copy.sha256`, "utf8").split(" ")[0];
const have = createHash("sha256").update(readFileSync("runtime/refsyn-escher-adapter.mjs")).digest("hex");
if (want !== have) { console.error("adapter changed since adapter_copy.mjs was made"); process.exit(2); }

const tasks = JSON.parse(readFileSync(`${D}/${variant === "WR" ? "tasks_rec.json" : "tasks.json"}`, "utf8"));
const rows = [];
for (const name of PROBLEMS[method]) {
  const raw = tasks.find((t) => t.name === name);
  const { evaluationMethod: _m, ...spec } = raw;
  const statuses = [];
  const t0 = process.hrtime.bigint();
  const job = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec))));
  let result = null, error = null;
  try {
    result = synthesizeWithMeasures(raw, job, { ...BUDGETS[budget], onDiagnostics: (d) => statuses.push(d.status) });
  } catch (e) {
    error = String(e?.stack ?? e);
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  rows.push({
    problem: name, success: result !== null, ms, statuses, error,
    cost: result?.cost ?? null, level: result?.depth ?? null,
    measure: result === null ? null : result.measure === null ? null : result.measure,
    term: result ? showTerm(result.body) : null,
    recursive: result ? showTerm(result.body).includes(`${job.functionName}(`) : false,
  });
}
console.log(JSON.stringify({ variant, budget, method, ...BUDGETS[budget], success: rows.every((r) => r.success), ms: rows.reduce((s, r) => s + r.ms, 0), rows }));
