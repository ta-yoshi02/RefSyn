// Same 5 demos, same synthesizer config and standard measure (anyArgSmaller);
// only the node ID assignment differs (original head-first vs reversed tail-first).
import fs from 'node:fs';
const R = '/Users/taku/workspace/kenkyu/proj-ref/refsyn';
const E = R + '/external/escher-ts/dist';
const { parseJsonSynthesisSpec, prepareJsonSynthesisJob } = await import(E + '/components/user-friendly-json.js');
const { anyArgSmaller } = await import(E + '/components/component.js');
const { showTerm } = await import(E + '/types/term.js');
const { AscendRecSynthesizer } = await import(E + '/synthesis/ascendrec/synthesizer.js');

const raw = JSON.parse(fs.readFileSync(R + '/docs/evaluation_cases/reruns/2026-11-13-no-penultimate/progression/varied-values/examples-5/tasks.json', 'utf8'))[0];

// Reverse node IDs within each example: i -> n-1-i (null = -1 untouched).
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

const rows = [];
for (const numbering of ['original', 'reversed']) {
  const task = numbering === 'original' ? raw : reverseIds(raw);
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(task)));
  for (const library of ['minimal', 'fields-only', 'current']) {
    const env = library === 'minimal' ? new Map([...job.env].filter(([k]) => ['isNull', 'nextOf'].includes(k)))
      : library === 'fields-only' ? new Map([...job.env].filter(([k]) => !['last_ptr', 'nthNextRef', 'findByValueRef'].includes(k)))
      : job.env;
    let diag;
    const s = new AscendRecSynthesizer({ maxCost: 20, timeoutMs: 2000, searchSizeFactor: 3, useReductionRules: true, onlyForwardSearch: false,
      argListCompare: anyArgSmaller, enforceDecreasingMeasure: true, recursiveInvariantArgIndices: job.recursiveInvariantArgIndices, onDiagnostics: (d) => { diag = d; } });
    const t0 = Date.now();
    const res = s.synthesize(job.functionName, job.inputTypes, job.inputNames, job.returnType, env, job.examples);
    rows.push({ numbering, library, ms: Date.now() - t0, status: diag?.status, levels: diag?.levels?.length, cost: res?.program.cost, term: res ? showTerm(res.program.body) : null });
    console.log(JSON.stringify(rows.at(-1)));
  }
  if (numbering === 'reversed') fs.writeFileSync(new URL('./reversed-tasks.json', import.meta.url), JSON.stringify([task], null, 1));
}
fs.writeFileSync(new URL('./renumber-result.json', import.meta.url), JSON.stringify(rows, null, 2));
