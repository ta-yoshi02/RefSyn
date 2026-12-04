#!/usr/bin/env node
// Replacement for scripts/run_escher.js (selected with ESCHER_JS_RUNNER), for this experiment only.
//   REFSYN_LIB=full : the library at the paper's commit, i.e. with penultimateRef after last_ptr
//                     (the working tree's src/escher_bridge.rs leaves it out).
//   REFSYN_LIB=base : without the heap traversal components added to escher-ts for RefSyn
//                     (last_ptr, penultimateRef, nthNextRef, findByValueRef).
//   REFSYN_LIB=nth  : like base, but keeps nthNextRef (decided after seeing the full/base results).
//   REFSYN_ADAPTER=new : runtime/refsyn-escher-adapter.mjs (working tree, C1).
//   REFSYN_ADAPTER=old : the adapter at HEAD (id order), copied to old-adapter.mjs.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../../..');
const lib = process.env.REFSYN_LIB ?? 'full';
const adapterPath = process.env.REFSYN_ADAPTER === 'old' ? join(here, 'old-adapter.mjs') : join(root, 'runtime/refsyn-escher-adapter.mjs');
const added = ['last_ptr', 'penultimateRef', 'nthNextRef', 'findByValueRef'];
const tasks = JSON.parse(fs.readFileSync(0, 'utf8'));
for (const task of tasks) {
  let comps = task.components ?? [];
  if (lib === 'base') comps = comps.filter((c) => !added.includes(c.ref ?? c.name));
  else if (lib === 'nth') comps = comps.filter((c) => !added.includes(c.ref ?? c.name) || (c.ref ?? c.name) === 'nthNextRef');
  else if (lib === 'full' && comps.some((c) => c.name === 'last_ptr') && !comps.some((c) => c.name === 'penultimateRef')) {
    const i = comps.findIndex((c) => c.name === 'last_ptr');
    comps = [...comps.slice(0, i + 1), { name: 'penultimateRef', kind: 'libraryRef', ref: 'penultimateRef' }, ...comps.slice(i + 1)];
  }
  task.components = comps;
}
if (process.env.REFSYN_LOG) fs.appendFileSync(process.env.REFSYN_LOG, JSON.stringify(tasks.map((t) => ({ name: t.name, components: t.components.map((c) => c.name) }))) + '\n');
const { runRefsynTasksJson } = await import(pathToFileURL(adapterPath).href);
process.stdout.write(runRefsynTasksJson(JSON.stringify(tasks), { quiet: true }));
