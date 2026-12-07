// Reproducible diagnostics for the three failure mechanisms reported in Section 6:
//   (A) Observational-equivalence shadowing between head(@nextHeap) and nextOf(@thisRef)
//       causing recursive measure failure on step 2 (0/10 timeout when head/tail/cons/nil/concat included)
//   (B) popBack-env base-case overfit (cost 10 tuple reusing nextHeap for both next' and prev')
//       and recovery in ~1.5s when a second base example separates nextHeap' != prevHeap'
//   (C) splitAfterAt-env reaching the general level-13 solution at ~21.6s (exceeding the 15s budget)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { recursiveImpl } from "../../../../external/escher-ts/dist/components/component.js";
import { AscendRecSynthesizer } from "../../../../external/escher-ts/dist/synthesis/ascendrec/synthesizer.js";
import { executeTerm, showTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { equalTermValue } from "../../../../external/escher-ts/dist/types/value.js";
import { withoutHeapEquality, reachableCountCompare } from "../2026-11-30-whole-state-field-readers-strict/adapter_copy.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const baseDir = path.resolve(here, "../2026-12-07-dll-whole-state-baseline");
const strictWr = JSON.parse(fs.readFileSync(path.join(baseDir, "tasks_strict_wr.json"), "utf8"));

const v = (name) => ({ kind: "var", name });
const c = (name, ...args) => ({ kind: "component", name, args });
const iff = (condition, thenBranch, elseBranch) => ({ kind: "if", condition, thenBranch, elseBranch });

// =========================================================================
// (A) head(@nextHeap) vs nextOf(@thisRef) shadowing + measure violation
// =========================================================================
const shadowingChecks = [];
for (const taskName of ["setAt-env", "append-env", "popBack-env", "concat-env", "removeAt-env", "splitAfterAt-env"]) {
  const raw = strictWr.find((t) => t.name === taskName);
  const { evaluationMethod: _m, ...spec } = raw;
  const job = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec))));
  const nextOfVec = job.examples.map(([args]) =>
    executeTerm((n) => args[job.inputNames.indexOf(n)], job.env, c("nextOf", v("thisRef"), v("nodeHeap"), v("nextHeap"))),
  );
  const headNextVec = job.examples.map(([args]) =>
    executeTerm((n) => args[job.inputNames.indexOf(n)], job.env, c("head", v("nextHeap"))),
  );
  shadowingChecks.push({
    task: taskName,
    identicalOnAll3Demos: JSON.stringify(nextOfVec) === JSON.stringify(headNextVec),
    values: nextOfVec.map((x) => x.value),
  });
}

// Verify that replacing nextOf(thisRef) with head(nextHeap) in setAt-env fails training example 1 (arg0=2)
const setAtRaw = strictWr.find((t) => t.name === "setAt-env");
const { evaluationMethod: _sm, ...setAtSpec } = setAtRaw;
const setAtJob = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(setAtSpec))));
const setAtSig = {
  name: setAtJob.functionName,
  argNames: setAtJob.inputNames,
  inputTypes: setAtJob.inputTypes,
  returnType: setAtJob.returnType,
};
const setAtCompare = reachableCountCompare(
  setAtJob.inputNames.indexOf(setAtRaw.refsynMeta.thisRefName),
  setAtJob.inputNames.indexOf(setAtRaw.refsynMeta.classHeapName),
  setAtJob.recursiveInvariantArgIndices,
  ["next"],
);
const setAtWithHeadRec = iff(
  c("isZero", v("arg0")),
  c("tripleHeap", c("storeAtRef", v("valHeap"), v("thisRef"), v("arg1")), v("nextHeap"), v("prevHeap")),
  c(
    "setAt-env",
    c("head", v("nextHeap")),
    v("nodeHeap"),
    v("valHeap"),
    v("nextHeap"),
    v("prevHeap"),
    c("dec", v("arg0")),
    v("arg1"),
  ),
);
const setAtWithHeadImpl = recursiveImpl(setAtSig, setAtJob.env, setAtCompare, setAtWithHeadRec, {
  enforceDecreasingMeasure: true,
  invariantArgIndices: setAtJob.recursiveInvariantArgIndices,
});
const setAtWithHeadTrainResults = setAtJob.examples.map(([args, expected], idx) => {
  const actual = setAtWithHeadImpl.executeEfficient(args);
  return {
    exampleIdx: idx,
    arg0: args[5]?.value,
    actualTag: actual.tag,
    matchesExpected: equalTermValue(actual, expected),
  };
});

// =========================================================================
// (B) popBack-env base-case overfit & disambiguation with a 2nd base demo
// =========================================================================
const UNUSED = new Set(["head", "tail", "cons", "nil", "concat"]);
const popRaw = strictWr.find((t) => t.name === "popBack-env");
const { evaluationMethod: _pm, ...popSpec } = popRaw;
popSpec.components = popSpec.components.filter((x) => !UNUSED.has(x.name));
const popJob = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(popSpec))));
const cost10Overfit = c(
  "tripleHeap",
  v("valHeap"),
  c("storeAtRef", v("nextHeap"), v("thisRef"), c("nullRef")),
  c("storeAtRef", v("nextHeap"), v("thisRef"), c("nullRef")),
);
const popOverfitCheck = popJob.examples.map(([args, want], idx) => {
  const condVal = executeTerm(
    (n) => args[popJob.inputNames.indexOf(n)],
    popJob.env,
    c("isNull", c("nextOf", c("nextOf", v("thisRef"), v("nodeHeap"), v("nextHeap")), v("nodeHeap"), v("nextHeap"))),
  );
  const actual = executeTerm((n) => args[popJob.inputNames.indexOf(n)], popJob.env, cost10Overfit);
  return { exampleIdx: idx, isBaseCase: condVal.value === true, cost10OverfitMatches: equalTermValue(actual, want) };
});

const popDisambSpec = JSON.parse(JSON.stringify(popSpec));
popDisambSpec.examples.push([
  [
    { ref: 2 },
    [
      { object: { className: "DLNode", fields: { val: { ref: 0 }, next: { ref: 1 }, prev: { ref: -1 } } } },
      { object: { className: "DLNode", fields: { val: { ref: 1 }, next: { ref: -1 }, prev: { ref: 0 } } } },
      { object: { className: "DLNode", fields: { val: { ref: 2 }, next: { ref: 3 }, prev: { ref: -1 } } } },
      { object: { className: "DLNode", fields: { val: { ref: 3 }, next: { ref: -1 }, prev: { ref: 2 } } } },
    ],
    [1, 2, 10, 20],
    [{ ref: 1 }, { ref: -1 }, { ref: 3 }, { ref: -1 }],
    [{ ref: -1 }, { ref: 0 }, { ref: -1 }, { ref: 2 }],
  ],
  {
    pair: [
      [1, 2, 10, 20],
      {
        pair: [
          [{ ref: 1 }, { ref: -1 }, { ref: -1 }, { ref: -1 }],
          [{ ref: -1 }, { ref: 0 }, { ref: -1 }, { ref: -1 }],
        ],
      },
    ],
  },
]);
const popDisambJob = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(popDisambSpec))));
const popCompare = reachableCountCompare(
  popDisambJob.inputNames.indexOf(popRaw.refsynMeta.thisRefName),
  popDisambJob.inputNames.indexOf(popRaw.refsynMeta.classHeapName),
  popDisambJob.recursiveInvariantArgIndices,
  ["next"],
);
const tPop0 = performance.now();
const popDisambRes = new AscendRecSynthesizer({
  maxCost: 14,
  timeoutMs: 15000,
  searchSizeFactor: 3,
  recursiveArgCostMode: "passthrough",
  useReductionRules: true,
  onlyForwardSearch: false,
  argListCompare: popCompare,
  recursiveInvariantArgIndices: popDisambJob.recursiveInvariantArgIndices,
}).synthesize(
  popDisambJob.functionName,
  popDisambJob.inputTypes,
  popDisambJob.inputNames,
  popDisambJob.returnType,
  popDisambJob.env,
  popDisambJob.examples,
);
const popDisambMs = Math.round(performance.now() - tPop0);

// =========================================================================
// (C) splitAfterAt-env reaching level 13 under 30s single-measure timeout
// =========================================================================
const splitRaw = strictWr.find((t) => t.name === "splitAfterAt-env");
const { evaluationMethod: _spm, ...splitSpec } = splitRaw;
splitSpec.components = splitSpec.components.filter((x) => !UNUSED.has(x.name));
const splitJob = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(splitSpec))));
const splitCompare = reachableCountCompare(
  splitJob.inputNames.indexOf(splitRaw.refsynMeta.thisRefName),
  splitJob.inputNames.indexOf(splitRaw.refsynMeta.classHeapName),
  splitJob.recursiveInvariantArgIndices,
  ["next"],
);
let splitDiag = null;
const tSplit0 = performance.now();
const splitRes = new AscendRecSynthesizer({
  maxCost: 13,
  timeoutMs: 30000,
  searchSizeFactor: 3,
  recursiveArgCostMode: "passthrough",
  useReductionRules: true,
  onlyForwardSearch: false,
  argListCompare: splitCompare,
  recursiveInvariantArgIndices: splitJob.recursiveInvariantArgIndices,
  onDiagnostics: (d) => {
    splitDiag = d;
  },
}).synthesize(splitJob.functionName, splitJob.inputTypes, splitJob.inputNames, splitJob.returnType, splitJob.env, splitJob.examples);
const splitMs = Math.round(performance.now() - tSplit0);
const splitProducts = (splitDiag?.levels ?? []).reduce((s, l) => s + l.related.productsEvaluated + l.unrelated.productsEvaluated, 0);

const report = {
  A_headShadowing: {
    shadowingChecks,
    setAtWithHeadTrainResults,
  },
  B_popBackBaseOverfit: {
    popOverfitCheck,
    disambiguatedWithExtraBaseDemo: {
      success: popDisambRes !== null,
      ms: popDisambMs,
      cost: popDisambRes?.program.cost ?? null,
      level: popDisambRes?.program.depth ?? null,
      term: popDisambRes ? showTerm(popDisambRes.program.body) : null,
    },
  },
  C_splitAfterAt30s: {
    success: splitRes !== null,
    status: splitDiag?.status ?? null,
    ms: splitMs,
    maxLevel: splitDiag?.levels?.at(-1)?.level ?? null,
    totalProductsEvaluated: splitProducts,
    cost: splitRes?.program.cost ?? null,
    term: splitRes ? showTerm(splitRes.program.body) : null,
  },
};

fs.writeFileSync(path.join(here, "failure_causes_diagnostics.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
console.log(JSON.stringify(report, null, 2));
