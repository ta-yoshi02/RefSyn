// C1: enumerate every non-empty set S of pointer fields, run AscendRec once per S with the decrease
// check "reachable-node count along S must shrink", keep every result (no early stop), then compare
// selection rules that do not look at the evaluation inputs.
// escher-ts source and dist are not modified. Usage: node run-c1.mjs
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const R = '/Users/taku/workspace/kenkyu/proj-ref/refsyn';
const ET = R + '/external/escher-ts';
const E = ET + '/dist';
const OUT = dirname(fileURLToPath(import.meta.url));
const { parseJsonSynthesisSpec, prepareJsonSynthesisJob } = await import(E + '/components/user-friendly-json.js');
const { recursiveImpl } = await import(E + '/components/component.js');
const { showTerm } = await import(E + '/types/term.js');
const { equalTermValue } = await import(E + '/types/value.js');
const { AscendRecSynthesizer } = await import(E + '/synthesis/ascendrec/synthesizer.js');

const BUDGET = { maxCost: 20, searchSizeFactor: 3, deleteAllErr: true, timeoutMs: 1000, useReductionRules: true, onlyForwardSearch: false };
// Fresh seeds: 20261118 was already looked at in run.mjs. EVAL is only used for the final score;
// QUERY is the pool the "ask on disagreement" rule may draw extra demonstrations from.
const SEED_EVAL = 20261119, SEED_QUERY = 20261120, N = 300;

const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const subsets = (xs) => { const out = []; for (let m = 1; m < 1 << xs.length; m += 1) out.push(xs.filter((_, i) => m & (1 << i))); return out; };

const structural = ({ classRefIdx, heapIdx, invariant }, fields) => {
  const sameInv = (a, b) => invariant.every((i) => equalTermValue(a[i], b[i]));
  const size = (ref, heap) => {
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
  return (a, b) => {
    if (!sameInv(a, b)) return false;
    const i = classRefIdx[0];
    const x = size(a[i], a[heapIdx]), y = size(b[i], b[heapIdx]);
    return x !== null && y !== null && x < y;
  };
};

const genDll = (raw, rand, count) => {
  const extra = raw.signature.args ?? [];
  const dummy = raw.signature.returnType === 'Int' ? 0 : raw.signature.returnType === 'Bool' ? false : { ref: -1 };
  const out = [];
  for (let k = 0; k < count; k += 1) {
    const L = Math.floor(rand() * 9);
    const ids = Array.from({ length: L }, (_, i) => i);
    for (let i = L - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const vals = Array.from({ length: L }, () => Math.floor(rand() * 11) - 5);
    const heap = Array.from({ length: L }, () => null);
    const valueHeap = Array.from({ length: L }, () => 0);
    ids.forEach((id, pos) => {
      heap[id] = { object: { className: 'DLNode', fields: { value: { ref: id }, next: { ref: pos + 1 < L ? ids[pos + 1] : -1 }, prev: { ref: pos > 0 ? ids[pos - 1] : -1 } } } };
      valueHeap[id] = vals[pos];
    });
    const args = [L === 0 ? { ref: -1 } : { ref: ids[Math.floor(rand() * L)] }, heap, valueHeap, heap, heap];
    for (const a of extra) {
      if (a.name === 'n') args.push(Math.floor(rand() * (L + 2)));
      else if (a.name === 'target') args.push(L > 0 && rand() < 0.6 ? vals[Math.floor(rand() * L)] : Math.floor(rand() * 11) - 5);
      else throw new Error('unknown extra arg ' + a.name);
    }
    out.push([args, dummy]);
  }
  return out;
};

const dir = ET + '/examples/benchmarks-dllist';
const tasks = [];
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const text = fs.readFileSync(join(dir, file), 'utf8');
  const raw = JSON.parse(text);
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(text));
  const classNames = raw.classes.map((c) => c.name);
  const ptrFields = [...new Set(raw.classes.flatMap((c) => Object.entries(c.fields).filter(([, t]) => classNames.some((n) => t === `Ref[${n}]`)).map(([f]) => f)))];
  const ts = (t) => JSON.stringify(t);
  const classRefIdx = job.inputTypes.map((t, i) => [t, i]).filter(([t]) => /"Ref"/.test(ts(t)) && classNames.some((n) => ts(t).includes(n))).map(([, i]) => i);
  const heapIdx = job.inputNames.findIndex((_, i) => /"List"/.test(ts(job.inputTypes[i])) && classNames.some((c) => ts(job.inputTypes[i]).includes(c)));
  const ctx = { classRefIdx, heapIdx, invariant: job.recursiveInvariantArgIndices };
  const signature = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };
  const labelled = (seed) => {
    const hj = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify({ ...raw, examples: genDll(raw, rng(seed), N) })));
    return hj.examples.map(([args]) => [args, job.oracle(args)]);
  };
  const evalSet = labelled(SEED_EVAL), querySet = labelled(SEED_QUERY);

  const cands = [];
  let totalMs = 0;
  for (const S of subsets(ptrFields)) {
    const cmp = structural(ctx, S);
    let diag;
    const synth = new AscendRecSynthesizer({ ...BUDGET, argListCompare: cmp, enforceDecreasingMeasure: true, recursiveInvariantArgIndices: ctx.invariant, onDiagnostics: (d) => { diag = d; } });
    const t0 = Date.now();
    const res = synth.synthesize(job.functionName, job.inputTypes, job.inputNames, job.returnType, job.env, job.examples);
    const ms = Date.now() - t0; totalMs += ms;
    const c = { S: S.join('+'), ms, status: diag?.status ?? (res ? 'success' : 'fail') };
    if (res) {
      const body = res.program.body;
      const term = showTerm(body);
      // Run under the same measure S that admitted it (escher-ts semantics).
      const impl = recursiveImpl(signature, job.env, cmp, body, { enforceDecreasingMeasure: true, invariantArgIndices: ctx.invariant });
      const run = (args) => impl.executeEfficient(args);
      Object.assign(c, { cost: res.program.cost, level: res.program.depth, recursive: new RegExp(`\\b${job.functionName}\\(`).test(term), term, run,
        evalScore: evalSet.filter(([a, e]) => equalTermValue(run(a), e)).length });
    }
    cands.push(c);
  }
  tasks.push({ name: job.functionName, totalMs, cands, evalSet, querySet });
  console.log(job.functionName, totalMs + 'ms', cands.map((c) => `${c.S}:${c.status}${c.cost ? `/c${c.cost}/L${c.level}${c.recursive ? '/rec' : ''}/${c.evalScore}` : ''}`).join('  '));
}

// ---------- selection rules (none looks at evalSet) ----------
const ok = (cs) => cs.filter((c) => c.term);
const byCost = (a, b) => a.cost - b.cost || a.level - b.level;
const rules = {
  'first:next→prev→both': (cs) => ok(cs)[0],
  'first:prev→next→both': (cs) => { const o = ok(cs); return o.find((c) => c.S === 'prev') ?? o.find((c) => c.S === 'next') ?? o.find((c) => c.S === 'next+prev'); },
  'minLevel': (cs) => ok(cs).sort((a, b) => a.level - b.level || a.cost - b.cost)[0],
  'minCost': (cs) => ok(cs).sort(byCost)[0],
  'recursiveFirst,minCost': (cs) => ok(cs).sort((a, b) => (b.recursive - a.recursive) || byCost(a, b))[0],
};
// Ask on disagreement: while surviving candidates disagree on some query input, show the user (oracle)
// the first such input, drop candidates that answer it wrongly; then take minCost. Counts queries.
const askOnDisagreement = (cs, querySet) => {
  let alive = ok(cs); let queries = 0;
  for (;;) {
    if (alive.length <= 1) break;
    const q = querySet.find(([a]) => alive.some((c) => !equalTermValue(c.run(a), alive[0].run(a))));
    if (!q) break;
    queries += 1;
    alive = alive.filter((c) => equalTermValue(c.run(q[0]), q[1]));
  }
  return { pick: alive.sort(byCost)[0], queries };
};

const summary = tasks.map((t) => {
  const row = { task: t.name, totalMs: t.totalMs, oracleBest: Math.max(0, ...ok(t.cands).map((c) => c.evalScore)) };
  for (const [name, rule] of Object.entries(rules)) { const p = rule(t.cands); row[name] = p ? `${p.S}:${p.evalScore}` : 'none'; }
  const a = askOnDisagreement(t.cands, t.querySet);
  row.askOnDisagreement = a.pick ? `${a.pick.S}:${a.pick.evalScore} (q=${a.queries})` : `none (q=${a.queries})`;
  return row;
});
console.table(summary);
fs.writeFileSync(join(OUT, 'results-c1.json'), JSON.stringify({
  budget: BUDGET, seeds: { eval: SEED_EVAL, query: SEED_QUERY, n: N }, node: process.version,
  escherTsDist: 'external/escher-ts/dist (built 2026-10-20, unmodified)',
  candidates: tasks.map((t) => ({ task: t.name, totalMs: t.totalMs, cands: t.cands.map(({ run, ...c }) => c) })), summary,
}, null, 2));
