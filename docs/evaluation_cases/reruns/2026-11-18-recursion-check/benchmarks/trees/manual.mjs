// [copied from run.mjs up to the checks] C1 on parent-pointer binary trees. Decisions are fixed in PREREGISTRATION.md (written before any run).
// escher-ts source and dist are not modified. Usage: node run.mjs
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const R = '/Users/taku/workspace/kenkyu/proj-ref/refsyn';
const E = R + '/external/escher-ts/dist';
const OUT = dirname(fileURLToPath(import.meta.url));
const { parseJsonSynthesisSpec, prepareJsonSynthesisJob } = await import(E + '/components/user-friendly-json.js');
const { anyArgSmaller, recursiveImpl } = await import(E + '/components/component.js');
const { showTerm } = await import(E + '/types/term.js');
const { equalTermValue } = await import(E + '/types/value.js');
const { AscendRecSynthesizer } = await import(E + '/synthesis/ascendrec/synthesizer.js');

const BUDGET = { maxCost: 30, searchSizeFactor: 3, deleteAllErr: true, timeoutMs: Number(process.env.TIMEOUT_MS ?? 1000), useReductionRules: true, onlyForwardSearch: false };
const FIELDS = ['left', 'right', 'parent'];
const SEED_EVAL = 20261121, SEED_QUERY = 20261122, N = 300;
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- trees ----------
// A tree is { nodes: [{ val, left, right, parent }] indexed by id (-1 = null) }.
const toHeaps = (tree) => ({
  nodeHeap: tree.nodes.map((n, id) => ({ object: { className: 'TreeNode', fields: { value: { ref: id }, left: { ref: n.left }, right: { ref: n.right }, parent: { ref: n.parent } } } })),
  valueHeap: tree.nodes.map((n) => n.val),
});
// Build from a shape given as [parentIndex, side] per node in creation order (node 0 = root), then relabel ids by perm.
const build = (shape, vals, perm = shape.map((_, i) => i)) => {
  const nodes = shape.map(() => ({ val: 0, left: -1, right: -1, parent: -1 }));
  shape.forEach(([p, side], i) => {
    const id = perm[i]; nodes[id].val = vals[i];
    if (p >= 0) { nodes[id].parent = perm[p]; nodes[perm[p]][side] = id; }
  });
  return { nodes };
};

// ---------- oracles (plain JS on the tree) ----------
const N_ = (t, i) => t.nodes[i];
const oracles = {
  rootRef: (t, x) => { if (x < 0) return -1; while (N_(t, x).parent >= 0) x = N_(t, x).parent; return x; },
  depth: (t, x) => { if (x < 0) return 0; let d = 0; while (N_(t, x).parent >= 0) { x = N_(t, x).parent; d += 1; } return d; },
  leftmostRef: (t, x) => { if (x < 0) return -1; while (N_(t, x).left >= 0) x = N_(t, x).left; return x; },
  rightmostRef: (t, x) => { if (x < 0) return -1; while (N_(t, x).right >= 0) x = N_(t, x).right; return x; },
  treeSize: (t, x) => (x < 0 ? 0 : 1 + oracles.treeSize(t, N_(t, x).left) + oracles.treeSize(t, N_(t, x).right)),
  treeSum: (t, x) => (x < 0 ? 0 : N_(t, x).val + oracles.treeSum(t, N_(t, x).left) + oracles.treeSum(t, N_(t, x).right)),
  containsValue: (t, x, target) => x >= 0 && (N_(t, x).val === target || oracles.containsValue(t, N_(t, x).left, target) || oracles.containsValue(t, N_(t, x).right, target)),
};
const isRefRet = (name) => name.endsWith('Ref');
const retType = (name) => (isRefRet(name) ? 'Ref[TreeNode]' : name === 'containsValue' ? 'Bool' : 'Int');
const wrapOut = (name, v) => (isRefRet(name) ? { ref: v } : v);

const eqTarget = { name: 'isValueEqTarget', kind: 'js', inputTypes: ['Ref[TreeNode]', 'List[TreeNode]', 'List[Int]', 'Int'], returnType: 'Bool', args: ['thisRef', 'nodeHeap', 'valueHeap', 'target'],
  bodyJs: "const i = thisRef.ref; if (i < 0 || i >= nodeHeap.length) return false; const r = nodeHeap[i].object.fields.value.ref; return valueHeap[r] === target;" };
const lib = (n) => ({ name: n, kind: 'libraryRef', ref: n });
const components = {
  rootRef: [lib('isNull')], leftmostRef: [lib('isNull')], rightmostRef: [lib('isNull')],
  depth: [lib('isNull'), { name: 'zero', kind: 'intConst', value: 0 }, { name: 'inc', kind: 'intUnary', op: 'inc' }],
  treeSize: [lib('isNull'), { name: 'zero', kind: 'intConst', value: 0 }, { name: 'inc', kind: 'intUnary', op: 'inc' }, { name: 'add', kind: 'intBinary', op: 'add' }],
  treeSum: [lib('isNull'), { name: 'zero', kind: 'intConst', value: 0 }, { name: 'add', kind: 'intBinary', op: 'add' }],
  containsValue: [lib('isNull'), eqTarget, lib('or')],
};

// ---------- demonstrations (fixed in PREREGISTRATION.md) ----------
const T1 = build([[-1], [0, 'left'], [0, 'right'], [1, 'left'], [2, 'right']], [5, 3, 8, 1, 9]);
const T2 = build([[-1], [0, 'right'], [1, 'left'], [2, 'right']], [4, 7, 6, 2]);
const T3 = build([[-1]], [10]);
// DEV=1 (development run, NOT preregistered): add deeper / bushier trees to the demonstrations.
const DEV = process.env.DEV === '1';
const T4 = build([[-1], [0, 'left'], [0, 'right'], [1, 'left'], [1, 'right'], [2, 'left'], [2, 'right']], [2, -3, 6, 0, 4, -1, 7]);
const T5 = build([[-1], [0, 'left'], [1, 'left'], [2, 'right'], [3, 'left'], [0, 'right']], [-2, 9, 1, 3, -4, 5]);
const demoTrees = DEV ? [T1, T2, T3, T4, T5] : [T1, T2, T3];
const demoInputs = (name) => {
  const out = [];
  const targetsFor = { 0: [8, 0], 1: [6, 5], 2: [10], 3: [-1, 5], 4: [-4, 8] };
  demoTrees.forEach((t, k) => {
    for (const target of name === 'containsValue' ? targetsFor[k] : [null]) for (let x = 0; x < t.nodes.length; x += 1) out.push({ tree: t, x, target });
  });
  out.push({ tree: T3, x: -1, target: name === 'containsValue' ? 10 : null });
  return out;
};

// ---------- random held-out trees ----------
const randomTree = (rand) => {
  const L = 1 + Math.floor(rand() * 12);
  const kind = Math.floor(rand() * 3);
  const shape = [[-1]];
  for (let i = 1; i < L; i += 1) {
    if (kind === 0) shape.push([i - 1, 'left']);
    else if (kind === 1) shape.push([i - 1, 'right']);
    else {
      for (;;) { const p = Math.floor(rand() * i); const side = rand() < 0.5 ? 'left' : 'right'; if (!shape.some(([q, s], j) => j > 0 && q === p && s === side)) { shape.push([p, side]); break; } }
    }
  }
  const perm = Array.from({ length: L }, (_, i) => i);
  for (let i = L - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  return build(shape, Array.from({ length: L }, () => Math.floor(rand() * 11) - 5), perm);
};
const randomInputs = (name, seed) => {
  const rand = rng(seed);
  return Array.from({ length: N }, () => {
    const t = randomTree(rand);
    const x = rand() < 0.1 ? -1 : Math.floor(rand() * t.nodes.length);
    const target = name === 'containsValue' ? (rand() < 0.5 ? t.nodes[Math.floor(rand() * t.nodes.length)].val : Math.floor(rand() * 11) - 5) : null;
    return { tree: t, x, target };
  });
};

// ---------- spec ----------
let argNames = null;
const specOf = (name, inputs) => {
  const examples = inputs.map(({ tree, x, target }) => {
    const h = toHeaps(tree);
    const byName = { thisRef: { ref: x }, nodeHeap: h.nodeHeap, valueHeap: h.valueHeap, leftHeap: h.nodeHeap, rightHeap: h.nodeHeap, parentHeap: h.nodeHeap, target };
    const args = (argNames ?? ['thisRef', 'nodeHeap', 'valueHeap', 'leftHeap', 'rightHeap', 'parentHeap', ...(target === null ? [] : ['target'])]).map((n) => byName[n]);
    return [args, wrapOut(name, oracles[name](tree, x, target))];
  });
  return JSON.stringify({ name, category: 'classes', classes: [{ name: 'TreeNode', fields: { value: 'Ref[Int]', left: 'Ref[TreeNode]', right: 'Ref[TreeNode]', parent: 'Ref[TreeNode]' } }],
    exposeClassComponents: false, autoClassFieldComponents: true,
    signature: { returnType: retType(name), ...(name === 'containsValue' ? { args: [{ name: 'target', type: 'Int', immutable: true }] } : {}) },
    components: components[name], examples });
};

// ---------- checks ----------
const subsets = (xs) => { const out = []; for (let m = 1; m < 1 << xs.length; m += 1) out.push(xs.filter((_, i) => m & (1 << i))); return out; };
const mkChecks = (job) => {
  const thisIdx = job.inputNames.indexOf('thisRef'), heapIdx = job.inputNames.indexOf('nodeHeap');
  const inv = job.recursiveInvariantArgIndices;
  const sameInv = (a, b) => inv.every((i) => equalTermValue(a[i], b[i]));
  const reach = (fields) => (ref, heap) => {
    if (ref?.tag !== 'ref' || heap?.tag !== 'list') return null;
    const seen = new Set(); const st = [ref.value];
    while (st.length) { const n = st.pop(); if (n === -1 || seen.has(n)) continue; const o = heap.elems[n]; if (n < 0 || o?.tag !== 'object') return null; seen.add(n); for (const f of fields) { const v = o.fields[f]; if (v?.tag === 'ref') st.push(v.value); } }
    return seen.size;
  };
  const checks = [];
  for (const S of subsets(FIELDS)) {
    const size = reach(S);
    checks.push({ name: `{${S.join(',')}}`, c1: true, cmp: (a, b) => { if (!sameInv(a, b)) return false; const x = size(a[thisIdx], a[heapIdx]), y = size(b[thisIdx], b[heapIdx]); return x !== null && y !== null && x < y; }, enforce: true });
  }
  checks.push({ name: 'id', cmp: anyArgSmaller, enforce: true });
  checks.push({ name: 'path', cmp: (a, b) => sameInv(a, b) && !equalTermValue(a[thisIdx], b[thisIdx]), enforce: true });
  checks.push({ name: 'control:unchecked', cmp: anyArgSmaller, enforce: false });
  return checks;
};


// ================= manual.mjs: hand-built intended programs, no search =================
const { varTerm: v, componentTerm: c, ifTerm } = await import(E + '/types/term.js');
const H = v('nodeHeap'), V = v('valueHeap'), T = v('thisRef');
const heaps = [H, V, v('leftHeap'), v('rightHeap'), v('parentHeap')];
const rec = (fn, x, extra = []) => c(fn, [x, ...heaps, ...extra]);
const leftOf = (x) => c('leftOf', [x, H, v('leftHeap')]);
const rightOf = (x) => c('rightOf', [x, H, v('rightHeap')]);
const parentOf = (x) => c('parentOf', [x, H, v('parentHeap')]);
const intended = {
  rootRef: ifTerm(c('isNull', [parentOf(T)]), T, rec('rootRef', parentOf(T))),
  depth: ifTerm(c('isNull', [parentOf(T)]), c('zero', []), c('inc', [rec('depth', parentOf(T))])),
  leftmostRef: ifTerm(c('isNull', [leftOf(T)]), T, rec('leftmostRef', leftOf(T))),
  rightmostRef: ifTerm(c('isNull', [rightOf(T)]), T, rec('rightmostRef', rightOf(T))),
  treeSize: ifTerm(c('isNull', [T]), c('zero', []), c('inc', [c('add', [rec('treeSize', leftOf(T)), rec('treeSize', rightOf(T))])])),
  treeSum: ifTerm(c('isNull', [T]), c('zero', []), c('add', [c('loadInt', [V, c('valueOf', [T, H, V])]), c('add', [rec('treeSum', leftOf(T)), rec('treeSum', rightOf(T))])])),
  containsValue: ifTerm(c('isNull', [T]), c('falseConst', []), ifTerm(c('isValueEqTarget', [T, H, V, v('target')]), c('trueConst', []),
    c('or', [rec('containsValue', leftOf(T), [v('target')]), rec('containsValue', rightOf(T), [v('target')])]))),
};
const cost = (t) => (t.kind === 'var' ? 1 : t.kind === 'component' ? 1 + t.args.reduce((s, a) => s + cost(a), 0) : 1 + cost(t.condition) + cost(t.thenBranch) + cost(t.elseBranch));
// Leaves = maximal non-if subterms (what AscendRec must enumerate at a level <= maxCost); conditions likewise.
const leaves = (t) => (t.kind === 'if' ? [t.condition, ...leaves(t.thenBranch), ...leaves(t.elseBranch)] : [t]);
const recCalls = (t, fn, acc = []) => { if (t.kind === 'component') { if (t.name === fn) acc.push(t); t.args.forEach((a) => recCalls(a, fn, acc)); } else if (t.kind === 'if') { recCalls(t.condition, fn, acc); recCalls(t.thenBranch, fn, acc); recCalls(t.elseBranch, fn, acc); } return acc; };
const { executeTerm } = await import(E + '/types/term.js');

const out = [];
for (const name of Object.keys(intended)) {
  argNames = null;
  const job0 = prepareJsonSynthesisJob(parseJsonSynthesisSpec(specOf(name, demoInputs(name))));
  argNames = job0.inputNames;
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(specOf(name, demoInputs(name))));
  const sig = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };
  const inv = job.recursiveInvariantArgIndices;
  const evalSet = prepareJsonSynthesisJob(parseJsonSynthesisSpec(specOf(name, randomInputs(name, SEED_EVAL)))).examples;
  const body = intended[name];
  const row = { task: name, term: showTerm(body), totalCost: cost(body), leafCosts: leaves(body).map(cost), maxLeafCost: Math.max(...leaves(body).map(cost)), maxCost: BUDGET.maxCost, demos: job.examples.length };
  // Known-map coverage: during search a recursive call is answered only if its argument tuple is itself a demo input.
  const key = (args) => JSON.stringify(args);
  const demoKeys = new Set(job.examples.map(([a]) => key(a)));
  let needed = 0, missing = 0; const missingSamples = [];
  for (const [args] of job.examples) {
    const vars = new Map(job.inputNames.map((n, i) => [n, args[i]]));
    for (const call of recCalls(body, name)) {
      // Evaluate the call's argument terms on this demo; calls whose argument is an error (e.g. leftOf(null)) are not reached.
      const argVals = call.args.map((a) => executeTerm((n) => vars.get(n), job.env, a)); // argument terms contain no recursive call (B3)
      if (argVals.some((x) => x.tag === 'error')) continue;
      needed += 1; if (!demoKeys.has(key(argVals))) { missing += 1; if (missingSamples.length < 3) missingSamples.push(`this=${JSON.stringify(args[0])} -> call this=${JSON.stringify(argVals[0])}`); }
    }
  }
  Object.assign(row, { recCallsOnDemos: needed, notInDemos: missing, missingSamples });
  for (const ck of mkChecks(job)) {
    const impl = recursiveImpl(sig, job.env, ck.cmp, body, { enforceDecreasingMeasure: ck.enforce, invariantArgIndices: ck.enforce ? inv : [] });
    const score = (set) => set.filter(([a, e]) => equalTermValue(impl.executeEfficient(a), e)).length;
    row[ck.name] = `${score(job.examples)}/${job.examples.length} demos, ${score(evalSet)}/${evalSet.length} eval`;
  }
  out.push(row);
  console.log(JSON.stringify(row, null, 1));
}
fs.writeFileSync(join(OUT, 'manual-results.json'), JSON.stringify({ note: 'dev: hand-built intended programs evaluated with recursiveImpl, no search', budget: BUDGET, rows: out }, null, 2));
