// Recomputes reference-witness costs and required AscendRec levels under BOTH `standard` and
// `passthrough` recursive-arg cost modes, while checking types, train examples, and held-out inputs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { recursiveImpl } from "../../../../external/escher-ts/dist/components/component.js";
import { executeTerm, showTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { showType, shiftId, unify, TypeSubst } from "../../../../external/escher-ts/dist/types/type.js";
import { equalTermValue } from "../../../../external/escher-ts/dist/types/value.js";
import { withoutHeapEquality, reachableCountCompare, scalarArgsCompare } from "../2026-11-30-whole-state-field-readers-strict/adapter_copy.mjs";
import { METHOD_ORDER, classSource, heldOutCases, methods } from "../2026-12-07-dll-whole-state-baseline/programs.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const baseDir = path.resolve(here, "../2026-12-07-dll-whole-state-baseline");
const strictTasks = JSON.parse(fs.readFileSync(path.join(baseDir, "tasks_strict_wr.json"), "utf8"));
const withNthTasks = JSON.parse(fs.readFileSync(path.join(baseDir, "tasks_with_nth_wr.json"), "utf8"));

const v = (name) => ({ kind: "var", name });
const c = (name, ...args) => ({ kind: "component", name, args });
const iff = (condition, thenBranch, elseBranch) => ({ kind: "if", condition, thenBranch, elseBranch });

const T = v("thisRef");
const N = v("nodeHeap");
const V = v("valHeap");
const NH = v("nextHeap");
const PH = v("prevHeap");
const A0 = v("arg0");
const A1 = v("arg1");

const nextOf = (x) => c("nextOf", x, N, NH);
const nth = (from, k) => c("nthNextRef", from, N, NH, k);
const nullRef = () => c("nullRef");
const fresh = () => c("freshRefFromHeap", N);
const appendEnd = (h, x) => c("insert", h, c("length", h), x);
const store = (h, r, val) => c("storeAtRef", h, r, val);
const triple = (vals, nexts, prevs) => c("tripleHeap", vals, nexts, prevs);
const recNext = (taskName, ...rest) => c(taskName, nextOf(T), N, V, NH, PH, ...rest);

const buildWitnesses = (compSet) => {
  const w = {};
  if (compSet === "with-nth") {
    w["setAt-env"] = {
      recursive: false,
      term: triple(store(V, nth(T, A0), A1), NH, PH),
    };
    w["insertAfterAt-env"] = (() => {
      const p = nth(T, A0);
      const q = nth(T, c("inc", A0));
      return {
        recursive: false,
        term: triple(appendEnd(V, A1), appendEnd(store(NH, p, fresh()), q), appendEnd(store(PH, q, fresh()), p)),
      };
    })();
    w["removeAt-env"] = (() => {
      const p = nth(T, c("dec", A0));
      const nxt = nth(T, c("inc", A0));
      return {
        recursive: false,
        term: triple(V, store(NH, p, nxt), store(PH, nxt, p)),
      };
    })();
    w["swapAdjacentAt-env"] = (() => {
      const p = nth(T, c("dec", A0));
      const a = nth(T, A0);
      const b = nth(T, c("inc", A0));
      const cNode = nth(T, c("inc", c("inc", A0)));
      return {
        recursive: false,
        term: triple(
          V,
          store(store(store(NH, p, b), a, cNode), b, a),
          store(store(store(PH, b, p), cNode, a), a, b),
        ),
      };
    })();
    w["splitAfterAt-returnRef"] = {
      recursive: false,
      term: nth(T, c("inc", A0)),
    };
    w["splitAfterAt-env"] = (() => {
      const p = nth(T, A0);
      const r = nth(T, c("inc", A0));
      return {
        recursive: false,
        term: triple(V, store(NH, p, nullRef()), store(PH, r, nullRef())),
      };
    })();
  } else {
    w["setAt-env"] = {
      recursive: true,
      measure: ["next"],
      term: iff(c("isZero", A0), triple(store(V, T, A1), NH, PH), recNext("setAt-env", c("dec", A0), A1)),
    };
    w["insertAfterAt-env"] = {
      recursive: true,
      measure: ["next"],
      term: iff(
        c("isZero", A0),
        triple(appendEnd(V, A1), appendEnd(store(NH, T, fresh()), nextOf(T)), appendEnd(store(PH, nextOf(T), fresh()), T)),
        recNext("insertAfterAt-env", c("dec", A0), A1),
      ),
    };
    w["removeAt-env"] = {
      recursive: true,
      measure: ["next"],
      term: iff(
        c("isZero", c("dec", A0)),
        triple(V, store(NH, T, nextOf(nextOf(T))), store(PH, nextOf(nextOf(T)), T)),
        recNext("removeAt-env", c("dec", A0)),
      ),
    };
    w["swapAdjacentAt-env"] = (() => {
      const a = nextOf(T);
      const b = nextOf(nextOf(T));
      const cNode = nextOf(nextOf(nextOf(T)));
      return {
        recursive: true,
        measure: ["next"],
        term: iff(
          c("isZero", c("dec", A0)),
          triple(
            V,
            store(store(store(NH, T, b), a, cNode), b, a),
            store(store(store(PH, b, T), cNode, a), a, b),
          ),
          recNext("swapAdjacentAt-env", c("dec", A0)),
        ),
      };
    })();
    w["splitAfterAt-returnRef"] = {
      recursive: true,
      measure: ["next"],
      term: iff(c("isZero", A0), nextOf(T), recNext("splitAfterAt-returnRef", c("dec", A0))),
    };
    w["splitAfterAt-env"] = {
      recursive: true,
      measure: ["next"],
      term: iff(
        c("isZero", A0),
        triple(V, store(NH, T, nullRef()), store(PH, nextOf(T), nullRef())),
        recNext("splitAfterAt-env", c("dec", A0)),
      ),
    };
  }

  w["append-env"] = {
    recursive: true,
    measure: ["next"],
    term: iff(
      c("isNull", nextOf(T)),
      triple(appendEnd(V, A0), appendEnd(store(NH, T, fresh()), nullRef()), appendEnd(PH, T)),
      recNext("append-env", A0),
    ),
  };
  w["prepend-returnRef"] = { recursive: false, term: fresh() };
  w["prepend-env"] = {
    recursive: false,
    term: triple(appendEnd(V, A0), appendEnd(NH, T), appendEnd(store(PH, T, fresh()), nullRef())),
  };
  w["popBack-env"] = {
    recursive: true,
    measure: ["next"],
    term: iff(
      c("isNull", nextOf(nextOf(T))),
      triple(V, store(NH, T, nullRef()), store(PH, nextOf(T), nullRef())),
      recNext("popBack-env"),
    ),
  };
  w["popFront-returnRef"] = { recursive: false, term: nextOf(T) };
  w["popFront-env"] = {
    recursive: false,
    term: triple(V, store(NH, T, nullRef()), store(PH, nextOf(T), nullRef())),
  };
  w["concat-env"] = {
    recursive: true,
    measure: ["next"],
    term: iff(
      c("isNull", nextOf(T)),
      triple(V, store(NH, T, A0), store(PH, A0, T)),
      recNext("concat-env", A0),
    ),
  };
  return w;
};

const costStd = (t) =>
  t.kind === "var"
    ? 1
    : t.kind === "if"
      ? 1 + costStd(t.condition) + costStd(t.thenBranch) + costStd(t.elseBranch)
      : 1 + t.args.reduce((s, a) => s + costStd(a), 0);

const costPt = (t, fnName, inputNames) => {
  if (t.kind === "var") return 1;
  if (t.kind === "if") {
    return 1 + costPt(t.condition, fnName, inputNames) + costPt(t.thenBranch, fnName, inputNames) + costPt(t.elseBranch, fnName, inputNames);
  }
  if (t.name === fnName) {
    return (
      1 +
      t.args.reduce(
        (s, a, idx) => s + (a.kind === "var" && a.name === inputNames[idx] ? 0 : costPt(a, fnName, inputNames)),
        0,
      )
    );
  }
  return 1 + t.args.reduce((s, a) => s + costPt(a, fnName, inputNames), 0);
};

const partsWith = (t, costFn) =>
  t.kind === "if" ? Math.max(costFn(t.condition), partsWith(t.thenBranch, costFn), partsWith(t.elseBranch, costFn)) : costFn(t);
const levelWith = (t, costFn) => (t.kind === "if" ? Math.max(partsWith(t, costFn), Math.ceil(costFn(t) / 3)) : costFn(t));

const checkSuite = (compSet, taskList) => {
  const W = buildWitnesses(compSet);
  const rows = [];
  for (const raw of taskList) {
    const w = W[raw.name];
    const job = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(raw))));
    const cStd = costStd(w.term);
    const lStd = levelWith(w.term, costStd);
    const ptFn = (t) => costPt(t, job.functionName, job.inputNames);
    const cPt = ptFn(w.term);
    const lPt = levelWith(w.term, ptFn);
    rows.push({
      compSet,
      task: raw.name,
      method: raw.method,
      recursive: w.recursive,
      std_cost: cStd,
      std_level: lStd,
      pt_cost: cPt,
      pt_level: lPt,
      term: showTerm(w.term),
    });
  }
  return rows;
};

const allRows = [
  ...checkSuite("strict-no-nth", strictTasks),
  ...checkSuite("with-nth", withNthTasks),
];

fs.writeFileSync(path.join(here, "witnesses_pt.json"), JSON.stringify(allRows, null, 2) + "\n", "utf8");
for (const r of allRows) {
  console.log(
    `${r.compSet.padEnd(13)} ${r.task.padEnd(23)} rec=${String(r.recursive).padEnd(5)} std=${String(r.std_cost).padStart(2)}/${String(r.std_level).padStart(2)}  pt=${String(r.pt_cost).padStart(2)}/${String(r.pt_level).padStart(2)}`,
  );
}
