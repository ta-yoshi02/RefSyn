// Diagnostic: runs one hole of a saved escher-ts task file (base components only) through the adapter
// of REFSYN_ROOT, printing each completed level with the elapsed time, the number of terms of that
// cost and the JS heap in use, so a run that runs out of memory still shows how far it got.
// Usage: REFSYN_ROOT=... ESCHER_TS_TIMEOUT_MS=... node --max-old-space-size=N probe-hole.mjs <task.json> <hole>
import fs from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.env.REFSYN_ROOT;
const [file, hole] = process.argv.slice(2);
const E = join(root, 'external/escher-ts/dist');
const { AscendRecState } = await import(pathToFileURL(join(E, 'synthesis/ascendrec/state.js')).href);
const t0 = Date.now();
const original = AscendRecState.prototype.createLibrariesForThisLevel;
AscendRecState.prototype.createLibrariesForThisLevel = function (level) {
  const r = original.call(this, level);
  const terms = this.termsOfCost(level).length;
  const pool = (this.nonRecByCost.get(level)?.length ?? 0) + (this.recByCost.get(level)?.size ?? 0);
  console.error(JSON.stringify({ hole, level, ms: Date.now() - t0, terms, pool, heapMB: Math.round(process.memoryUsage().heapUsed / 2 ** 20) }));
  return r;
};
const added = ['last_ptr', 'penultimateRef', 'nthNextRef', 'findByValueRef'];
const tasks = JSON.parse(fs.readFileSync(file, 'utf8')).filter((t) => t.name === hole);
for (const t of tasks) t.components = t.components.filter((c) => !added.includes(c.ref ?? c.name));
// DROP=dupes removes each explicit argument equal to an earlier one on every example; DROP=a,b
// removes the named explicit arguments. Examples list thisRef, the heaps, then the explicit arguments.
if (process.env.DROP) {
  for (const t of tasks) {
    const names = t.signature.args.map((a) => a.name);
    const offset = t.examples[0][0].length - names.length;
    const col = (k) => t.examples.map(([inputs]) => JSON.stringify(inputs[offset + k]));
    const drop = process.env.DROP === 'dupes'
      ? names.filter((_, k) => names.slice(0, k).some((_, j) => col(j).every((v, x) => v === col(k)[x])))
      : process.env.DROP.split(',');
    const keep = names.map((n) => !drop.includes(n));
    t.signature.args = t.signature.args.filter((_, k) => keep[k]);
    t.refsynMeta.explicitArgs = t.refsynMeta.explicitArgs.filter((a) => !drop.includes(a.name));
    t.examples = t.examples.map(([inputs, out]) => [inputs.filter((_, x) => x < offset || keep[x - offset]), out]);
    console.error(JSON.stringify({ hole, dropped: drop, args: t.signature.args.map((a) => a.name) }));
  }
}
// KEEP=a,b keeps only the named components (library and field accessors) in the search environment.
if (process.env.KEEP) {
  const keep = process.env.KEEP.split(',');
  const { AscendRecSynthesizer } = await import(pathToFileURL(join(E, 'synthesis/ascendrec/synthesizer.js')).href);
  const synthesize = AscendRecSynthesizer.prototype.synthesize;
  AscendRecSynthesizer.prototype.synthesize = function (name, types, names, ret, env, examples) {
    const kept = new Map([...env].filter(([n]) => keep.includes(n)));
    console.error(JSON.stringify({ hole, components: [...kept.keys()] }));
    return synthesize.call(this, name, types, names, ret, kept, examples);
  };
}
const { runRefsynTasksJson } = await import(pathToFileURL(join(root, 'runtime/refsyn-escher-adapter.mjs')).href);
const out = JSON.parse(runRefsynTasksJson(JSON.stringify(tasks), { quiet: true }));
console.log(JSON.stringify({ hole, ms: Date.now() - t0, success: out[0]?.success, rendered: out[0]?.rendered?.split('=').slice(1).join('=').trim(), error: out[0]?.error }));
