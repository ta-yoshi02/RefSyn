// MOLD 側の escher-ts ランナー（ESCHER_JS_RUNNER に指定）。scripts/run_escher.js と同じく作業ツリーの
// アダプター runtime/refsyn-escher-adapter.mjs の runRefsynTasks を呼び、同じ JSON を標準出力に返す。
// 違いは、穴の課題を1つずつ runRefsynTasks([task]) で解いて各穴の時間（準備＋探索＋翻訳）を測ることと、
// 受け取った課題と時間を MOLD_DUMP（ファイルパス）に保存することだけ。runRefsynTasks は課題ごとに独立に
// 解くので、1つずつ呼んでも結果は変わらない。予算は環境変数 ESCHER_TS_* でアダプターに渡る。
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const adapter = path.resolve(here, "../../../../../runtime/refsyn-escher-adapter.mjs");
const { runRefsynTasks } = await import(pathToFileURL(adapter).href);
const tasks = JSON.parse(readFileSync(0, "utf8"));
const outcomes = [];
const timings = [];
for (const task of tasks) {
  const t0 = process.hrtime.bigint();
  const [outcome] = runRefsynTasks([task]);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  outcomes.push(outcome);
  timings.push({ name: task.name, ms, success: outcome.success, rendered: outcome.rendered, error: outcome.error });
}
if (process.env.MOLD_DUMP) {
  writeFileSync(process.env.MOLD_DUMP, JSON.stringify({
    env: { ESCHER_TS_MAX_COST: process.env.ESCHER_TS_MAX_COST ?? null, ESCHER_TS_TIMEOUT_MS: process.env.ESCHER_TS_TIMEOUT_MS ?? null, ESCHER_TS_SEARCH_SIZE_FACTOR: process.env.ESCHER_TS_SEARCH_SIZE_FACTOR ?? null },
    timings, tasks,
  }, null, 1));
}
process.stdout.write(JSON.stringify(outcomes));
