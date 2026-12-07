// Verifies hand-written general DLL Whole-State witnesses for all 13 sub-tasks (10 methods)
// under both `strict-no-nth` and `with-nth`:
//   (1) Type-checks each term by unification
//   (2) Computes term cost and required AscendRec level (assuming searchSizeFactor = 3)
//   (3) Executes against all training examples
//   (4) Executes against all unseen held-out cases under BOTH default and roots-first heap orders.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from "../../../../external/escher-ts/dist/components/user-friendly-json.js";
import { recursiveImpl } from "../../../../external/escher-ts/dist/components/component.js";
import { executeTerm, showTerm } from "../../../../external/escher-ts/dist/types/term.js";
import { showType, shiftId, unify, TypeSubst } from "../../../../external/escher-ts/dist/types/type.js";
import { equalTermValue } from "../../../../external/escher-ts/dist/types/value.js";
import { withoutHeapEquality, reachableCountCompare, scalarArgsCompare } from "../2026-11-30-whole-state-field-readers-strict/adapter_copy.mjs";
import { METHOD_ORDER, classSource, heldOutCases, methods } from "./programs.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const strictTasks = JSON.parse(fs.readFileSync(path.join(here, "tasks_strict_wr.json"), "utf8"));
const withNthTasks = JSON.parse(fs.readFileSync(path.join(here, "tasks_with_nth_wr.json"), "utf8"));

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

// Build witnesses for both strict-no-nth and with-nth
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

  // Traversal/fixed methods share identical recursive/non-recursive definitions across strict & with-nth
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

const cost = (t) =>
  t.kind === "var"
    ? 1
    : t.kind === "if"
      ? 1 + cost(t.condition) + cost(t.thenBranch) + cost(t.elseBranch)
      : 1 + t.args.reduce((s, a) => s + cost(a), 0);
const parts = (t) =>
  t.kind === "if" ? Math.max(cost(t.condition), parts(t.thenBranch), parts(t.elseBranch)) : cost(t);
const level = (t) => (t.kind === "if" ? Math.max(parts(t), Math.ceil(cost(t) / 3)) : cost(t));

const typecheck = (job, term) => {
  let subst = TypeSubst.empty;
  let freshId = 1000;
  const errors = [];
  const parseBool = job.env.get("isNull").returnType;
  const infer = (t) => {
    if (t.kind === "var") return job.inputTypes[job.inputNames.indexOf(t.name)];
    if (t.kind === "if") {
      const ct = infer(t.condition);
      const a = infer(t.thenBranch);
      const b = infer(t.elseBranch);
      const s1 = unify(subst.apply(ct), parseBool);
      if (s1 === null) errors.push("if condition not Bool");
      else subst = subst.compose(s1);
      const s2 = unify(subst.apply(a), subst.apply(b));
      if (s2 === null) errors.push("if branches differ");
      else subst = subst.compose(s2);
      return a;
    }
    const impl =
      t.name === job.functionName
        ? { inputTypes: job.inputTypes, returnType: job.returnType }
        : job.env.get(t.name);
    if (impl === undefined) {
      errors.push(`unknown component ${t.name}`);
      return null;
    }
    const shift = freshId;
    freshId += 100;
    const paramTypes = impl.inputTypes.map((ty) => shiftId(ty, shift));
    t.args.forEach((arg, i) => {
      const actual = infer(arg);
      if (actual === null) return;
      const s = unify(subst.apply(paramTypes[i]), subst.apply(actual));
      if (s === null)
        errors.push(
          `${t.name} arg ${i + 1}: expected ${showType(subst.apply(paramTypes[i]))}, got ${showType(subst.apply(actual))}`,
        );
      else subst = subst.compose(s);
    });
    return shiftId(impl.returnType, shift);
  };
  const ty = infer(term);
  if (ty !== null) {
    const s = unify(subst.apply(ty), job.returnType);
    if (s === null) errors.push(`return: expected ${showType(job.returnType)}, got ${showType(subst.apply(ty))}`);
  }
  return errors;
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
  return [enc(receiver), nodeHeap, valHeap, nextHeap, prevHeap, ...args.map((a) => (a !== null && typeof a === "object" ? enc(a) : a))];
};

const evalOne = (raw, job, term, recursive, measure, args, expected) => {
  try {
    let actual;
    if (recursive) {
      const meta = raw.refsynMeta;
      const compare =
        measure === "scalar-args"
          ? scalarArgsCompare(
              meta.explicitArgs.map((a) => job.inputNames.indexOf(a.name)),
              job.recursiveInvariantArgIndices,
            )
          : reachableCountCompare(
              job.inputNames.indexOf(meta.thisRefName),
              job.inputNames.indexOf(meta.classHeapName),
              job.recursiveInvariantArgIndices,
              measure,
            );
      const signature = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };
      actual = recursiveImpl(signature, job.env, compare, term, {
        enforceDecreasingMeasure: true,
        invariantArgIndices: job.recursiveInvariantArgIndices,
      }).executeEfficient(args);
    } else {
      actual = executeTerm((n) => args[job.inputNames.indexOf(n)], job.env, term);
    }
    return equalTermValue(actual, expected);
  } catch (_e) {
    return false;
  }
};

const checkSuite = (compSet, taskList) => {
  const W = buildWitnesses(compSet);
  const rows = [];
  for (const raw of taskList) {
    const w = W[raw.name];
    const job = withoutHeapEquality(prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(raw))));
    const typeErrors = typecheck(job, w.term);
    const trainResults = job.examples.map(([args, expected]) =>
      evalOne(raw, job, w.term, w.recursive, w.measure ?? ["next"], args, expected),
    );

    // Held-out check under both default and roots-first
    const method = raw.method;
    const DLNode = new Function(`${classSource(method)}\nreturn DLNode;`)();
    const hcases = heldOutCases(method);
    const heldout = {};
    for (const orderMode of ["default", "roots-first"]) {
      let agree = 0;
      const failNames = [];
      for (const hc of hcases) {
        const before = hc.build({ DLNode });
        const nodes = heapOrder(before.receiver, before.args, before.roots, orderMode);
        const input = encodeState(nodes, before.receiver, before.args);
        const returned = before.receiver[method](...before.args);
        const after = [...nodes];
        for (const n of heapOrder(returned ?? null, [], { r: before.receiver, ...before.roots }, orderMode)) {
          if (!after.includes(n)) after.push(n);
        }
        const enc = (n) => ({ ref: n === null || n === undefined ? -1 : after.indexOf(n) });
        const expected =
          raw.problemKind === "returnRef"
            ? enc(returned)
            : {
                pair: [
                  after.map((n) => n.val),
                  { pair: [after.map((n) => enc(n.next)), after.map((n) => enc(n.prev))] },
                ],
              };
        const { examples: _ex, ...spec } = raw;
        const hJob = withoutHeapEquality(
          prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify({ ...spec, examples: [[input, expected]] }))),
        );
        const [hArgs, hExpected] = hJob.examples[0];
        const ok = evalOne(raw, hJob, w.term, w.recursive, w.measure ?? ["next"], hArgs, hExpected);
        if (ok) agree += 1;
        else if (failNames.length < 3) failNames.push(hc.name);
      }
      heldout[orderMode] = { agree, total: hcases.length, failNames };
    }

    rows.push({
      compSet,
      task: raw.name,
      method,
      recursive: w.recursive,
      cost: cost(w.term),
      level_needed: level(w.term),
      well_typed: typeErrors.length === 0,
      typeErrors,
      train_match: trainResults.every(Boolean),
      train_results: trainResults,
      heldout,
      term: showTerm(w.term),
    });
  }
  return rows;
};

const allRows = [
  ...checkSuite("strict-no-nth", strictTasks),
  ...checkSuite("with-nth", withNthTasks),
];

fs.writeFileSync(path.join(here, "witnesses.json"), JSON.stringify(allRows, null, 2) + "\n", "utf8");
for (const r of allRows) {
  const def = r.heldout.default;
  const rf = r.heldout["roots-first"];
  console.log(
    `${r.compSet.padEnd(13)} ${r.task.padEnd(23)} rec=${String(r.recursive).padEnd(5)} cost=${String(r.cost).padStart(2)} lvl=${String(r.level_needed).padStart(2)} typed=${r.well_typed} train=${r.train_results.map((x) => (x ? 1 : 0)).join("")} def=${def.agree}/${def.total} rf=${rf.agree}/${rf.total}`,
  );
  if (!r.well_typed || !r.train_match || def.agree !== def.total || rf.agree !== rf.total) {
    console.error("  FAILURE DETAILS:", r.typeErrors, def.failNames, rf.failNames);
  }
}
