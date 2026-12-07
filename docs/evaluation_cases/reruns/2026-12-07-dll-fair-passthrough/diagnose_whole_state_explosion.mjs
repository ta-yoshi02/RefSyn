// Diagnoses how far Whole-State PBE progresses (reached levels, evaluated candidate products,
// registered terms, and heap memory) under 15s and 180s budgets in passthrough mode.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { AscendRecSynthesizer } from "../../../../external/escher-ts/dist/synthesis/ascendrec/synthesizer.js";
import { showTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { withoutHeapEquality, reachableCountCompare } from "../2026-11-30-whole-state-field-readers-strict/adapter_copy.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const baseDir = path.resolve(here, "../2026-12-07-dll-whole-state-baseline");
const strictWr = JSON.parse(fs.readFileSync(path.join(baseDir, "tasks_strict_wr.json"), "utf8"));
const withNthW = JSON.parse(fs.readFileSync(path.join(baseDir, "tasks_with_nth_w.json"), "utf8"));

const cases = [
  { label: "setAt_strict_wr_15s", tasks: strictWr, problem: "setAt-env", recursive: true, timeoutMs: 15000, maxCost: 32 },
  { label: "setAt_strict_wr_180s", tasks: strictWr, problem: "setAt-env", recursive: true, timeoutMs: 180000, maxCost: 32 },
  { label: "setAt_with_nth_w_15s", tasks: withNthW, problem: "setAt-env", recursive: false, timeoutMs: 15000, maxCost: 32 },
  { label: "concat_strict_wr_15s", tasks: strictWr, problem: "concat-env", recursive: true, timeoutMs: 15000, maxCost: 32 },
];

const results = [];
for (const c of cases) {
  const raw = c.tasks.find((t) => t.name === c.problem);
  const { evaluationMethod: _m, ...spec } = raw;
  const job = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec))));
  const meta = raw.refsynMeta ?? {};
  const compare = c.recursive
    ? reachableCountCompare(
        job.inputNames.indexOf(meta.thisRefName),
        job.inputNames.indexOf(meta.classHeapName),
        job.recursiveInvariantArgIndices,
        ["next"],
      )
    : () => false;

  let diag = null;
  const t0 = performance.now();
  const result = new AscendRecSynthesizer({
    maxCost: c.maxCost,
    timeoutMs: c.timeoutMs,
    searchSizeFactor: 3,
    recursiveArgCostMode: "passthrough",
    useReductionRules: true,
    onlyForwardSearch: false,
    argListCompare: compare,
    recursiveInvariantArgIndices: job.recursiveInvariantArgIndices,
    onDiagnostics: (d) => {
      diag = d;
    },
  }).synthesize(job.functionName, job.inputTypes, job.inputNames, job.returnType, job.env, job.examples);
  const ms = Math.round(performance.now() - t0);
  const memMb = Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 10) / 10;

  const levels = (diag?.levels ?? []).map((lv) => ({
    level: lv.level,
    relatedProducts: lv.related.productsEvaluated,
    unrelatedProducts: lv.unrelated.productsEvaluated,
    totalProducts: lv.related.productsEvaluated + lv.unrelated.productsEvaluated,
    registeredNonRec: lv.related.registeredNonRec + lv.unrelated.registeredNonRec,
    registeredRec: lv.related.registeredRec + lv.unrelated.registeredRec,
    returnTermsCount: lv.returnTermsCount,
    boolTermsCount: lv.boolTermsCount,
    recReturnTermsCount: lv.recReturnTermsCount,
  }));
  const totalProducts = levels.reduce((s, x) => s + x.totalProducts, 0);
  const maxLevel = levels.length > 0 ? levels[levels.length - 1].level : 0;

  const entry = {
    label: c.label,
    problem: c.problem,
    recursive: c.recursive,
    timeoutMs: c.timeoutMs,
    maxCost: c.maxCost,
    status: diag?.status ?? "unknown",
    success: result !== null,
    term: result ? showTerm(result.program.body) : null,
    cost: result?.program.cost ?? null,
    ms,
    heapUsedMb: memMb,
    maxReachedLevel: maxLevel,
    totalProductsEvaluated: totalProducts,
    goalSearch: diag?.goalSearch ?? null,
    levels,
  };
  results.push(entry);
  console.log(
    `${entry.label.padEnd(24)} status=${entry.status.padEnd(9)} ok=${String(entry.success).padEnd(5)} ms=${String(entry.ms).padStart(6)} maxLvl=${entry.maxReachedLevel} products=${entry.totalProductsEvaluated} heap=${entry.heapUsedMb}MB`,
  );
  for (const lv of levels) {
    console.log(
      `  lvl=${lv.level}: prod=${lv.totalProducts} (rel=${lv.relatedProducts}, unrel=${lv.unrelatedProducts}) regNonRec=${lv.registeredNonRec} regRec=${lv.registeredRec} ret=${lv.returnTermsCount} bool=${lv.boolTermsCount} recRet=${lv.recReturnTermsCount}`,
    );
  }
}

fs.writeFileSync(path.join(here, "explosion_diagnostics.json"), JSON.stringify(results, null, 2) + "\n", "utf8");
