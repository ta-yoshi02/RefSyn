// Compare the existing recursion check with ID-free alternatives on escher-ts's own benchmark suites.
// escher-ts source and dist are not modified; checks are injected through the AscendRec config.
// Usage (from anywhere): node run.mjs
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const R = '/Users/taku/workspace/kenkyu/proj-ref/refsyn';
const ET = R + '/external/escher-ts';
const E = ET + '/dist';
const OUT = dirname(fileURLToPath(import.meta.url));
const { parseJsonSynthesisSpec, prepareJsonSynthesisJob } = await import(E + '/components/user-friendly-json.js');
const { anyArgSmaller, recursiveImpl } = await import(E + '/components/component.js');
const { showTerm } = await import(E + '/types/term.js');
const { equalTermValue, smallerThan, greaterThan } = await import(E + '/types/value.js');
const { AscendRecSynthesizer } = await import(E + '/synthesis/ascendrec/synthesizer.js');

// Same budget as the escher-ts benchmark harness (defaultAscendRecBenchmarkRunOptions).
const BUDGET = { maxCost: 20, searchSizeFactor: 3, deleteAllErr: true, timeoutMs: 1000, useReductionRules: true, onlyForwardSearch: false };

// ---------- deterministic RNG ----------
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- checks ----------
// classRefIdx: positions of arguments whose type is a reference to a class object.
// heapIdx: position of the class heap (list of objects). fields: pointer fields used for the size.
const makeChecks = ({ classRefIdx, heapIdx, invariant, ptrFields }) => {
  const sameInv = (a, b) => invariant.every((i) => equalTermValue(a[i], b[i]));
  const reachSize = (fields) => (ref, heap) => {
    if (ref?.tag !== 'ref' || heap?.tag !== 'list') return null;
    const seen = new Set(); const st = [ref.value];
    while (st.length) {
      const n = st.pop();
      if (n === -1 || seen.has(n)) continue;
      const o = heap.elems[n];
      if (n < 0 || o?.tag !== 'object') return null;
      seen.add(n);
      for (const f of fields) { const v = o.fields[f]; if (v?.tag === 'ref') st.push(v.value); }
    }
    return seen.size;
  };
  // Decrease check kept: the class reference must shrink in the chosen size; heaps fixed; other args free.
  const structural = (fields) => {
    const size = reachSize(fields);
    return (a, b) => {
      if (!sameInv(a, b)) return false;
      const i = classRefIdx[0];
      const x = size(a[i], a[heapIdx]), y = size(b[i], b[heapIdx]);
      return x !== null && y !== null && x < y;
    };
  };
  // Not a size: the class reference must move to a different node; re-entry is rejected by escher-ts.
  const path = (a, b) => sameInv(a, b) && classRefIdx.some((i) => !equalTermValue(a[i], b[i]));
  const checks = { id: { cmp: anyArgSmaller, inv: invariant } };
  if (classRefIdx.length > 0 && heapIdx >= 0) {
    checks['struct:all'] = { cmp: structural(ptrFields), inv: invariant };
    for (const f of ptrFields) checks[`struct:${f}`] = { cmp: structural([f]), inv: invariant };
    checks.path = { cmp: path, inv: invariant };
  }
  return checks;
};

// ---------- held-out inputs for the doubly-linked suite ----------
const dummyOut = (ret) => (ret === 'Int' ? 0 : ret === 'Bool' ? false : { ref: -1 });
const genDll = (raw, rand, count) => {
  const extra = raw.signature.args ?? [];
  const out = [];
  for (let k = 0; k < count; k += 1) {
    const L = Math.floor(rand() * 9); // 0..8 nodes
    const ids = Array.from({ length: L }, (_, i) => i);
    for (let i = L - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } // random id layout
    const vals = Array.from({ length: L }, () => Math.floor(rand() * 11) - 5);
    const heap = Array.from({ length: L }, () => null);
    const valueHeap = Array.from({ length: L }, () => 0);
    ids.forEach((id, pos) => {
      heap[id] = { object: { className: 'DLNode', fields: { value: { ref: id }, next: { ref: pos + 1 < L ? ids[pos + 1] : -1 }, prev: { ref: pos > 0 ? ids[pos - 1] : -1 } } } };
      valueHeap[id] = vals[pos];
    });
    const thisRef = L === 0 ? { ref: -1 } : { ref: ids[Math.floor(rand() * L)] };
    const args = [thisRef, heap, valueHeap, heap, heap];
    for (const a of extra) {
      if (a.name === 'n') args.push(Math.floor(rand() * (L + 2)));
      else if (a.name === 'target') args.push(L > 0 && rand() < 0.6 ? vals[Math.floor(rand() * L)] : Math.floor(rand() * 11) - 5);
      else throw new Error('unknown extra arg ' + a.name);
    }
    out.push([args, dummyOut(raw.signature.returnType)]);
  }
  return out;
};

const suites = [
  ['dllist', ET + '/examples/benchmarks-dllist'],
  ['points', ET + '/examples/benchmarks-points'],
  ['pure', ET + '/examples/benchmarks-pure'],
];

const rows = [];
for (const [suite, dir] of suites) {
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const text = fs.readFileSync(join(dir, file), 'utf8');
    const raw = JSON.parse(text);
    const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(text));
    const classes = raw.classes ?? [];
    const classNames = classes.map((c) => c.name);
    const ptrFields = [...new Set(classes.flatMap((c) => Object.entries(c.fields).filter(([, t]) => classNames.some((n) => t === `Ref[${n}]`)).map(([f]) => f)))];
    const typeStr = (t) => JSON.stringify(t);
    const classRefIdx = job.inputTypes.map((t, i) => [t, i]).filter(([t]) => /"Ref"/.test(typeStr(t)) && classNames.some((n) => typeStr(t).includes(n))).map(([, i]) => i);
    const heapIdx = job.inputNames.findIndex((n, i) => /"List"/.test(typeStr(job.inputTypes[i])) && classNames.some((c) => typeStr(job.inputTypes[i]).includes(c)));
    const checks = makeChecks({ classRefIdx, heapIdx, invariant: job.recursiveInvariantArgIndices, ptrFields });

    let held = null;
    if (suite === 'dllist') {
      const gen = genDll(raw, rng(20261118), 300);
      const hj = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify({ ...raw, examples: gen })));
      held = hj.examples.map(([args]) => [args, job.oracle(args)]);
    }
    const signature = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };

    for (const [name, c] of Object.entries(checks)) {
      let diag;
      const synth = new AscendRecSynthesizer({ ...BUDGET, argListCompare: c.cmp, enforceDecreasingMeasure: true, recursiveInvariantArgIndices: c.inv, onDiagnostics: (d) => { diag = d; } });
      const t0 = Date.now();
      const res = synth.synthesize(job.functionName, job.inputTypes, job.inputNames, job.returnType, job.env, job.examples);
      const row = { suite, benchmark: job.functionName, check: name, ms: Date.now() - t0, status: diag?.status ?? (res ? 'success' : 'fail') };
      if (res) {
        const body = res.program.body;
        const term = showTerm(body);
        Object.assign(row, { cost: res.program.cost, level: res.program.depth, recursive: new RegExp(`\\b${job.functionName}\\(`).test(term), term });
        if (held) {
          // own: run with the same check as during synthesis. unchecked: no decrease check (what the generated JS does).
          const own = recursiveImpl(signature, job.env, c.cmp, body, { enforceDecreasingMeasure: true, invariantArgIndices: c.inv });
          const unchecked = recursiveImpl(signature, job.env, c.cmp, body, { enforceDecreasingMeasure: false, invariantArgIndices: [] });
          row.heldOwn = `${held.filter(([a, e]) => equalTermValue(own.executeEfficient(a), e)).length}/${held.length}`;
          row.heldUnchecked = `${held.filter(([a, e]) => equalTermValue(unchecked.executeEfficient(a), e)).length}/${held.length}`;
        }
      }
      rows.push(row);
      console.log([suite, row.benchmark, name, row.status, row.cost ?? '-', row.recursive ? 'rec' : '', row.heldOwn ?? '', row.heldUnchecked ?? '', row.ms + 'ms'].join('\t'));
    }
  }
}
fs.writeFileSync(join(OUT, 'results.json'), JSON.stringify({ budget: BUDGET, escherTsDist: 'external/escher-ts/dist (built 2026-10-20, unmodified)', node: process.version, heldOut: 'dllist only: 300 random doubly-linked lists per benchmark, 0..8 nodes, random id layout, seed 20261118, expected = benchmark oracle', rows }, null, 2));
