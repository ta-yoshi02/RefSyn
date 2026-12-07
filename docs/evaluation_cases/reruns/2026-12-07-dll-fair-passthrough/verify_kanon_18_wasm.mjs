// End-to-end verification of all 18 Kanon mold methods through the ACTUAL browser WASM pipeline:
//   web/pkg/refsyn.js (synthesize_browser)
//   -> runtime/refsyn-escher-adapter.mjs (default passthrough, browser-runner options)
//   -> runtime/whole-method-validation.mjs (validateWholeMethod)
//   -> held-out generalization checks (full DLNode suite + CircularDLNode/TreeNode/ParentTreeNode suites)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { classSource, heldOutCases, methods as dllMethods } from "../2026-12-07-dll-whole-state-baseline/programs.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");
const reqDir = path.join(here, "kanon_18_requests");

const parseArgInt = (flag, fallback) => {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    const n = Number.parseInt(process.argv[idx + 1], 10);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
};

const maxCost = parseArgInt("--maxCost", 20);
const timeoutMs = parseArgInt("--timeoutMs", 2000);
const searchSizeFactor = parseArgInt("--searchSizeFactor", 3);

const wasm = await import(pathToFileURL(path.join(repoRoot, "web/pkg/refsyn.js")).href);
const wasmBytes = fs.readFileSync(path.join(repoRoot, "web/pkg/refsyn_bg.wasm"));
wasm.initSync({ module: wasmBytes });

const { applyRefsynTaskOutcomes, runRefsynTasks } = await import(
  pathToFileURL(path.join(repoRoot, "runtime/refsyn-escher-adapter.mjs")).href
);
const { validateWholeMethod } = await import(
  pathToFileURL(path.join(repoRoot, "runtime/whole-method-validation.mjs")).href
);

const arrDL = (h, limit = 100) => {
  const fwd = [];
  let c = h;
  let tail = null;
  let k = 0;
  while (c !== null && c !== undefined) {
    k += 1;
    if (k > limit) throw new Error("cycle in DLNode fwd");
    fwd.push(c.val);
    tail = c;
    c = c.next;
  }
  const bwd = [];
  c = tail;
  k = 0;
  while (c !== null && c !== undefined) {
    k += 1;
    if (k > limit) throw new Error("cycle in DLNode bwd");
    bwd.push(c.val);
    c = c.prev;
  }
  if (JSON.stringify(fwd.slice().reverse()) !== JSON.stringify(bwd)) {
    throw new Error(`broken DLNode links fwd=${JSON.stringify(fwd)} bwd=${JSON.stringify(bwd)}`);
  }
  return fwd;
};

const evalDllHeldout = (method, response) => {
  const RefDLNode = new Function(`${classSource(method)}\nreturn DLNode;`)();
  const synSrc = `class DLNode {\n  constructor() { this.val = 0; this.prev = null; this.next = null; }\n${response.composed_method_code}\n${(response.code || []).join("\n")}\n}`;
  const SynthDLNode = vm.runInNewContext(`${synSrc}\nDLNode;`, {}, { timeout: 500 });
  const hcases = heldOutCases(method);
  let agree = 0;
  const failures = [];
  for (const hc of hcases) {
    const rb = hc.build({ DLNode: RefDLNode });
    const rRet = rb.receiver[method](...rb.args);
    const checkHead = method !== "prepend" && method !== "popFront";
    const wantHead = checkHead ? arrDL(rb.receiver) : null;
    const wantRet = dllMethods[method].returnsRef ? arrDL(rRet) : null;

    const sb = hc.build({ DLNode: SynthDLNode });
    try {
      const box = { recv: sb.receiver, args: sb.args, method, ret: null };
      vm.runInNewContext("ret = recv[method](...args);", box, { timeout: 500 });
      let ok = true;
      if (checkHead) {
        const synHead = arrDL(sb.receiver);
        ok = ok && JSON.stringify(synHead) === JSON.stringify(wantHead);
      }
      if (method === "popFront") {
        ok = ok && sb.receiver.next === null;
      }
      if (dllMethods[method].returnsRef) {
        const synRet = arrDL(box.ret);
        ok = ok && JSON.stringify(synRet) === JSON.stringify(wantRet) && box.ret !== null && box.ret.prev === null;
      }
      if (ok) agree += 1;
      else if (failures.length < 3) failures.push(hc.name);
    } catch (e) {
      if (failures.length < 3) failures.push(`${hc.name}: ${String(e?.message ?? e)}`);
    }
  }
  return { agree, total: hcases.length, failures };
};

const EXTRA_HELPERS = `
function mkCDLL(arr) {
  const ns = arr.map(v => { const n = new CircularDLNode(); n.val = v; n.prev = null; n.next = null; return n; });
  const len = ns.length;
  for (let i = 0; i < len; i++) {
    ns[i].next = ns[(i + 1) % len];
    ns[i].prev = ns[(i - 1 + len) % len];
  }
  return ns[0];
}
function arrCDLL(h, expectedLen) {
  const out = [];
  let c = h;
  for (let i = 0; i < expectedLen; i++) {
    if (!c) throw new Error("broken CDLL null at " + i);
    if (c.next.prev !== c) throw new Error("broken CDLL next.prev at " + i);
    out.push(c.val);
    c = c.next;
  }
  if (c !== h) throw new Error("CDLL did not close back to head");
  return out;
}
function mkTree(spec) {
  if (!spec) return null;
  const n = new TreeNode();
  n.val = spec[0];
  n.left = mkTree(spec[1]);
  n.right = mkTree(spec[2]);
  return n;
}
function arrTree(t, limit = 100) {
  let cnt = 0;
  function ser(x) {
    if (x === null || x === undefined) return null;
    if (++cnt > limit) throw new Error("cycle in TreeNode");
    return [x.val, ser(x.left), ser(x.right)];
  }
  return ser(t);
}
function mkPTree(spec, par = null) {
  if (!spec) return null;
  const n = new ParentTreeNode();
  n.val = spec[0];
  n.parent = par;
  n.left = mkPTree(spec[1], n);
  n.right = mkPTree(spec[2], n);
  return n;
}
function arrPTree(t, limit = 100) {
  let cnt = 0;
  function ser(x, expectedPar) {
    if (x === null || x === undefined) return null;
    if (++cnt > limit) throw new Error("cycle in ParentTreeNode");
    if (x.parent !== expectedPar) throw new Error("broken ParentTreeNode.parent at val=" + x.val);
    return [x.val, ser(x.left, x), ser(x.right, x)];
  }
  return ser(t, null);
}
function assertEq(a, b) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error("expected " + sb + ", got " + sa);
}
`;

const EXTRA_TESTS = {
  mold_cdll_insertAfterAt: {
    className: "CircularDLNode",
    fields: ["val", "prev", "next"],
    checks: [
      `const h = mkCDLL([11,22,33,44,55,66]); h.insertAfterAt(4, 999); assertEq(arrCDLL(h, 7), [11,22,33,44,55,999,66]);`,
      `const h = mkCDLL([1,2,3,4,5,6,7]); h.insertAfterAt(6, 888); assertEq(arrCDLL(h, 8), [1,2,3,4,5,6,7,888]);`,
      `const h = mkCDLL([10,20]); h.insertAfterAt(0, 15); assertEq(arrCDLL(h, 3), [10,15,20]);`,
    ],
  },
  mold_cdll_insertBeforeAt: {
    className: "CircularDLNode",
    fields: ["val", "prev", "next"],
    checks: [
      `const h = mkCDLL([11,22,33,44,55,66]); h.insertBeforeAt(4, 999); assertEq(arrCDLL(h, 7), [11,22,33,44,999,55,66]);`,
      `const h = mkCDLL([1,2,3,4,5,6]); h.insertBeforeAt(0, 888); assertEq(arrCDLL(h, 7), [1,2,3,4,5,6,888]); assertEq(h.prev.val, 888);`,
      `const h = mkCDLL([10,20]); h.insertBeforeAt(1, 15); assertEq(arrCDLL(h, 3), [10,15,20]);`,
    ],
  },
  mold_cdll_removeAt: {
    className: "CircularDLNode",
    fields: ["val", "prev", "next"],
    checks: [
      `const h = mkCDLL([11,22,33,44,55,66,77]); h.removeAt(5); assertEq(arrCDLL(h, 6), [11,22,33,44,55,77]);`,
      `const h = mkCDLL([1,2,3,4,5,6]); h.removeAt(5); assertEq(arrCDLL(h, 5), [1,2,3,4,5]);`,
      `const h = mkCDLL([10,20,30]); h.removeAt(1); assertEq(arrCDLL(h, 2), [10,30]);`,
    ],
  },
  mold_tree_rotateLeft: {
    className: "TreeNode",
    fields: ["val", "left", "right"],
    checks: [
      `const t = mkTree([10,[5,null,null],[20,[15,[12,null,null],[18,null,null]],[30,null,null]]]); const nt = t.rotateLeft(); assertEq(arrTree(nt), [20,[10,[5,null,null],[15,[12,null,null],[18,null,null]]],[30,null,null]]);`,
      `const t = mkTree([1,null,[3,[2,null,null],[4,null,null]]]); const nt = t.rotateLeft(); assertEq(arrTree(nt), [3,[1,null,[2,null,null]],[4,null,null]]);`,
      `const t = mkTree([10,null,[20,null,[30,null,null]]]); const nt = t.rotateLeft(); assertEq(arrTree(nt), [20,[10,null,null],[30,null,null]]);`,
    ],
  },
  mold_tree_rotateLeftRight: {
    className: "TreeNode",
    fields: ["val", "left", "right"],
    checks: [
      `const t = mkTree([30,[10,[5,null,null],[20,[15,null,null],[25,null,null]]],[40,null,null]]); const nt = t.rotateLeftRight(); assertEq(arrTree(nt), [20,[10,[5,null,null],[15,null,null]],[30,[25,null,null],[40,null,null]]]);`,
      `const t = mkTree([50,[20,null,[35,[28,[26,null,null],null],[42,null,[45,null,null]]]],null]); const nt = t.rotateLeftRight(); assertEq(arrTree(nt), [35,[20,null,[28,[26,null,null],null]],[50,[42,null,[45,null,null]],null]]);`,
      `const t = mkTree([30,[10,null,[20,null,null]],null]); const nt = t.rotateLeftRight(); assertEq(arrTree(nt), [20,[10,null,null],[30,null,null]]);`,
    ],
  },
  mold_tree_detachLeftmost: {
    className: "TreeNode",
    fields: ["val", "left", "right"],
    checks: [
      `const t = mkTree([100,[50,[25,[12,[6,null,null],null],[30,null,null]],null],[200,null,null]]); t.detachLeftmost(); assertEq(arrTree(t), [100,[50,[25,[12,null,null],[30,null,null]],null],[200,null,null]]);`,
      `const t = mkTree([100,[50,[25,null,null],[70,null,null]],[200,null,null]]); t.detachLeftmost(); assertEq(arrTree(t), [100,[50,null,[70,null,null]],[200,null,null]]);`,
      `const t = mkTree([10,[5,null,null],[20,null,null]]); t.detachLeftmost(); assertEq(arrTree(t), [10,null,[20,null,null]]);`,
    ],
  },
  mold_tree_graftLeftmost: {
    className: "TreeNode",
    fields: ["val", "left", "right"],
    checks: [
      `const t = mkTree([50,[30,[20,[10,[5,null,null],null],[25,null,null]],null],[70,null,null]]); const s = mkTree([1,null,[2,null,null]]); t.graftLeftmost(s); assertEq(arrTree(t), [50,[30,[20,[10,[5,[1,null,[2,null,null]],null],null],[25,null,null]],null],[70,null,null]]);`,
      `const t = mkTree([10,null,[20,null,[30,null,null]]]); const s = mkTree([3,null,null]); t.graftLeftmost(s); assertEq(arrTree(t), [10,[3,null,null],[20,null,[30,null,null]]]);`,
    ],
  },
  mold_ptree_insertLeftmost: {
    className: "ParentTreeNode",
    fields: ["val", "left", "right", "parent"],
    checks: [
      `const t = mkPTree([100,[50,[25,null,[30,null,null]],null],[200,null,null]]); t.insertLeftmost(777); assertEq(arrPTree(t), [100,[50,[25,[777,null,null],[30,null,null]],null],[200,null,null]]);`,
      `const t = mkPTree([100,[50,[25,[12,[6,null,null],null],null],[70,null,null]],null]); t.insertLeftmost(888); assertEq(arrPTree(t), [100,[50,[25,[12,[6,[888,null,null],null],null],null],[70,null,null]],null]);`,
      `const t = mkPTree([10,null,[20,null,null]]); t.insertLeftmost(5); assertEq(arrPTree(t), [10,[5,null,null],[20,null,null]]);`,
    ],
  },
};

const evalExtraHeldout = (slug, response) => {
  const spec = EXTRA_TESTS[slug];
  const initFields = spec.fields.map((f) => (f === "val" ? "this.val = 0;" : `this.${f} = null;`)).join(" ");
  const clsSrc = `class ${spec.className} {\n  constructor() { ${initFields} }\n${response.composed_method_code}\n${(response.code || []).join("\n")}\n}`;
  let agree = 0;
  const failures = [];
  for (let idx = 0; idx < spec.checks.length; idx += 1) {
    try {
      vm.runInNewContext(`${clsSrc}\n${EXTRA_HELPERS}\n(() => {\n${spec.checks[idx]}\n})();`, {}, { timeout: 500 });
      agree += 1;
    } catch (e) {
      failures.push(`case[${idx}]: ${String(e?.message ?? e)}`);
    }
  }
  return { agree, total: spec.checks.length, failures };
};

const slugs = fs.readdirSync(reqDir).filter((f) => f.endsWith(".json")).sort().map((f) => f.replace(/\.json$/, ""));
const results = [];
for (const slug of slugs) {
  const request = JSON.parse(fs.readFileSync(path.join(reqDir, `${slug}.json`), "utf8"));
  const t0 = performance.now();
  const artifacts = JSON.parse(wasm.synthesize_browser(JSON.stringify(request), JSON.stringify({ trace: false })));
  const response = JSON.parse(JSON.stringify(artifacts.response));
  const tasks = artifacts.task_json ? JSON.parse(artifacts.task_json) : [];
  response.code = Array.isArray(response.code) ? response.code : [];
  response.individual_codes = Array.isArray(response.individual_codes) ? response.individual_codes : [];
  if (tasks.length > 0) {
    const outcomes = runRefsynTasks(tasks, { quiet: true, maxCost, timeoutMs, searchSizeFactor });
    applyRefsynTaskOutcomes(response, outcomes);
  }
  const hasNth = (response.escher_results || []).some((r) => typeof r.rendered === "string" && r.rendered.includes("nthNextRef"));
  const validation = validateWholeMethod({ request, response, taskNames: tasks.map((t) => t.name) });
  const ms = Math.round(performance.now() - t0);

  let heldout = { agree: 0, total: 0, failures: ["whole-method validation failed"] };
  if (validation.status === "passed") {
    heldout = slug.startsWith("mold_dll_")
      ? evalDllHeldout(request.method_calls[0].methodName, response)
      : evalExtraHeldout(slug, response);
  }
  const passAll = validation.status === "passed" && heldout.agree === heldout.total && !hasNth;
  results.push({ slug, ms, holes: tasks.length, validation: validation.status, hasNth, heldout, passAll });
  console.log(
    `${slug.padEnd(28)} ${String(ms).padStart(5)}ms holes=${tasks.length} val=${validation.status.padEnd(6)} nth=${hasNth} heldout=${heldout.agree}/${heldout.total} -> ${passAll ? "PASS" : "FAIL"}`,
  );
  if (!passAll && heldout.failures.length > 0) {
    console.log("  details:", validation.error ?? heldout.failures.slice(0, 2));
  }
}

fs.writeFileSync(path.join(here, "kanon_18_wasm_results.json"), JSON.stringify({ maxCost, timeoutMs, searchSizeFactor, results }, null, 2) + "\n", "utf8");
const passed = results.filter((r) => r.passAll).length;
console.log(`\nSummary (timeoutMs=${timeoutMs}, maxCost=${maxCost}): ${passed}/${results.length} passed`);
if (passed !== results.length) {
  process.exitCode = 1;
}
