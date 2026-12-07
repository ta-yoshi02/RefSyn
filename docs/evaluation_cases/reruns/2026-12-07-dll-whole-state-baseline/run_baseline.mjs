// Single whole-state PBE trial for 1 DLL method across a (compSet, variant, budget).
// Usage: node run_baseline.mjs <strict-no-nth|with-nth> <W|WR> <a|b> <method>
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { showTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { synthesizeWithMeasures, withoutHeapEquality } from "../2026-11-30-whole-state-field-readers-strict/adapter_copy.mjs";
import { methods } from "./programs.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const [compSet, variant, budget, method] = process.argv.slice(2);

const BUDGETS = {
  a: { maxCost: 20, timeoutMs: 2000, searchSizeFactor: 3 },
  b: { maxCost: 32, timeoutMs: 15000, searchSizeFactor: 3 },
};

const want = readFileSync(path.join(root, "docs/evaluation_cases/reruns/2026-11-30-whole-state-field-readers-strict/adapter_copy.sha256"), "utf8").split(" ")[0];
const have = createHash("sha256").update(readFileSync(path.join(root, "runtime/refsyn-escher-adapter.mjs"))).digest("hex");
if (want !== have) {
  console.error("adapter changed since adapter_copy.mjs was made");
  process.exit(2);
}

const taskFile =
  compSet === "strict-no-nth"
    ? variant === "WR"
      ? "tasks_strict_wr.json"
      : "tasks_strict_w.json"
    : variant === "WR"
      ? "tasks_with_nth_wr.json"
      : "tasks_with_nth_w.json";

const tasks = JSON.parse(readFileSync(path.join(here, taskFile), "utf8"));
const subNames = methods[method].returnsRef ? [`${method}-env`, `${method}-returnRef`] : [`${method}-env`];

const rows = [];
for (const name of subNames) {
  const raw = tasks.find((t) => t.name === name);
  const { evaluationMethod: _m, ...spec } = raw;
  const statuses = [];
  const t0 = process.hrtime.bigint();
  const job = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec))));
  let result = null;
  let error = null;
  try {
    result = synthesizeWithMeasures(raw, job, {
      ...BUDGETS[budget],
      onDiagnostics: (d) => statuses.push(d.status),
    });
  } catch (e) {
    error = String(e?.stack ?? e);
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  rows.push({
    problem: name,
    problemKind: raw.problemKind,
    success: result !== null,
    ms,
    statuses,
    error,
    cost: result?.cost ?? null,
    level: result?.depth ?? null,
    measure: result === null ? null : result.measure,
    term: result ? showTerm(result.body) : null,
    bodyAst: result ? result.body : null,
    recursive: result ? showTerm(result.body).includes(`${job.functionName}(`) : false,
  });
}

console.log(
  JSON.stringify({
    compSet,
    variant,
    budget,
    method,
    ...BUDGETS[budget],
    success: rows.every((r) => r.success),
    ms: rows.reduce((s, r) => s + r.ms, 0),
    rows,
  }),
);
