// Minimal experiment: replace the reference comparison inside the recursion check.
// escher-ts source and dist are not modified; the comparison is injected through the synthesizer config.
//   id         : current official path (anyArgSmaller = |ref id| order, no invariant heap args)
//   structural : decrease check kept; size of a ref = number of nodes reachable through object-pointer fields
//   path       : no size; a recursive call must move to a different ref (caller), and the existing
//                in-progress re-entry check rejects revisiting a ref on the current call path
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

const D = R + '/docs/evaluation_cases/reruns/2026-11-13-no-penultimate';
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8')).find((x) => x.name === 'popBack_h0');
const base5 = load(D + '/progression/varied-values/examples-5/tasks.json');
const datasets = {
  two: load(D + '/without-tasks.json'),
  three: { ...base5, examples: base5.examples.slice(0, 3) },
  five: base5,
};

const reverseIds = (task) => {
  const t = structuredClone(task);
  t.examples = t.examples.map(([[thisRef, nodeHeap, nextHeap, valHeap], out]) => {
    const n = nodeHeap.length;
    const p = (r) => (r.ref < 0 ? r : { ref: n - 1 - r.ref });
    const perm = (arr) => arr.map((_, j) => arr[n - 1 - j]);
    const nh = perm(nodeHeap).map((o) => ({ object: { ...o.object, fields: { next: p(o.object.fields.next), val: p(o.object.fields.val) } } }));
    return [[p(thisRef), nh, perm(nextHeap).map(p), perm(valHeap)], p(out)];
  });
  return t;
};

// Object-pointer fields are taken from the declared field types, not from field names.
const pointerFieldsOf = (task) => task.classes.flatMap((c) => Object.entries(c.fields).filter(([, ty]) => /^Ref\[Object\[/.test(ty)).map(([f]) => f));

const makeMeasures = (task, job) => {
  const ptrFields = pointerFieldsOf(task);
  const thisIdx = job.inputNames.indexOf('thisRef');
  const nodeIdx = job.inputNames.indexOf('nodeHeap');
  const inv = job.recursiveInvariantArgIndices;
  const sameInvariant = (a, b) => inv.every((i) => equalTermValue(a[i], b[i]));
  const reach = (ref, heap) => {
    if (ref?.tag !== 'ref' || heap?.tag !== 'list') return null;
    const seen = new Set();
    const stack = [ref.value];
    while (stack.length) {
      const n = stack.pop();
      if (n === -1 || seen.has(n)) continue;
      const obj = heap.elems[n];
      if (n < 0 || obj?.tag !== 'object') return null;
      seen.add(n);
      for (const f of ptrFields) { const v = obj.fields[f]; if (v?.tag === 'ref') stack.push(v.value); }
    }
    return seen.size;
  };
  return {
    id: { argListCompare: anyArgSmaller, invariant: [] },
    structural: {
      argListCompare: (a, b) => {
        if (!sameInvariant(a, b)) return false;
        const ra = reach(a[thisIdx], a[nodeIdx]), rb = reach(b[thisIdx], b[nodeIdx]);
        return ra !== null && rb !== null && ra < rb;
      },
      invariant: inv,
    },
    path: {
      argListCompare: (a, b) => sameInvariant(a, b) && !equalTermValue(a[thisIdx], b[thisIdx]),
      invariant: inv,
    },
  };
};

const libraries = {
  minimal: (env) => new Map([...env].filter(([n]) => ['isNull', 'nextOf'].includes(n))),
  'fields-only': (env) => new Map([...env].filter(([n]) => !['last_ptr', 'nthNextRef', 'findByValueRef'].includes(n))),
  current: (env) => env,
};

// Held-out inputs: lengths 2..24 x 4 value patterns, head-first ids, expected = penultimate node.
const patterns = { asc: (i) => i, same: () => 7, neg: (i) => -i - 1, alt: (i) => (i % 2 ? 100 : -100) };
const heldOutExamples = [];
for (let len = 2; len <= 24; len += 1) for (const [, pat] of Object.entries(patterns)) {
  const nodes = Array.from({ length: len }, (_, i) => ({ object: { className: 'Node', fields: { next: { ref: i + 1 < len ? i + 1 : -1 }, val: { ref: i } } } }));
  heldOutExamples.push([[{ ref: 0 }, nodes, nodes.map((_, i) => ({ ref: i + 1 < len ? i + 1 : -1 })), nodes.map((_, i) => pat(i))], { ref: len - 2 }]);
}
// Cyclic input: 4 nodes, tail.next = head. Expected output is not defined; we only record what happens.
const cyc = Array.from({ length: 4 }, (_, i) => ({ object: { className: 'Node', fields: { next: { ref: (i + 1) % 4 }, val: { ref: i } } } }));
const cyclicExample = [[{ ref: 0 }, cyc, cyc.map((_, i) => ({ ref: (i + 1) % 4 })), [1, 2, 3, 4]], { ref: 2 }];

const rows = [];
for (const [dsName, ds] of Object.entries(datasets)) {
  for (const numbering of ['original', 'reversed']) {
    const task = numbering === 'original' ? ds : reverseIds(ds);
    const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(task)));
    const measures = makeMeasures(task, job);
    const heldJob = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify({ ...task, examples: heldOutExamples })));
    const cycJob = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify({ ...task, examples: [cyclicExample] })));
    for (const [libName, lib] of Object.entries(libraries)) {
      for (const [mName, m] of Object.entries(measures)) {
        let diag;
        const synth = new AscendRecSynthesizer({
          maxCost: 20, timeoutMs: 2000, searchSizeFactor: 3, useReductionRules: true, onlyForwardSearch: false,
          argListCompare: m.argListCompare, enforceDecreasingMeasure: true, recursiveInvariantArgIndices: m.invariant,
          onDiagnostics: (d) => { diag = d; },
        });
        const t0 = Date.now();
        const res = synth.synthesize(job.functionName, job.inputTypes, job.inputNames, job.returnType, lib(job.env), job.examples);
        const row = { dataset: dsName, numbering, library: libName, mechanism: mName, ms: Date.now() - t0, status: diag?.status, level: diag?.levels?.length };
        if (res) {
          const body = res.program.body;
          const term = showTerm(body);
          const signature = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };
          const impl = recursiveImpl(signature, job.env, m.argListCompare, body, { enforceDecreasingMeasure: true, invariantArgIndices: m.invariant });
          const held = heldJob.examples.filter(([args, exp]) => equalTermValue(impl.executeEfficient(args), exp)).length;
          const cycOut = impl.executeEfficient(cycJob.examples[0][0]);
          Object.assign(row, { cost: res.program.cost, recursive: term.includes(job.functionName + '('), heldOut: `${held}/${heldJob.examples.length}`, cyclic: cycOut.tag === 'ref' ? `ref ${cycOut.value}` : cycOut.tag, term });
        }
        rows.push(row);
        console.log(JSON.stringify({ ...row, term: row.term?.slice(0, 70) }));
      }
    }
  }
}
fs.writeFileSync(join(OUT, 'results.json'), JSON.stringify({ escherTsDist: 'external/escher-ts/dist (built 2026-10-20, unmodified)', node: process.version, rows }, null, 2));
