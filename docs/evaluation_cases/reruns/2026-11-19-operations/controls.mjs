// Checks the held-out comparison itself, before any synthesis: the reference method put in as the
// adopted code must match every input, and a method that does nothing must not.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { programs } from './programs.mjs';
import { recorded } from './recorded.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const compare = join(here, '../../../../scripts/compare_with_reference.mjs');
const all = [...recorded.map((r) => ({ ref: r.name, className: r.className, method: r.method, source: r.classSource })),
  ...programs.map((p) => ({ ref: p.name, className: p.className, method: p.name, source: p.method }))];
for (const x of all) {
  const text = x.source.match(new RegExp(`${x.method}\\([^)]*\\) \\{.*\\}`, 'm'))[0];
  const run = (composedMethod) => JSON.parse(execFileSync('node', [compare], { input: JSON.stringify({ reference: join(here, 'refs', `${x.ref}.mjs`), className: x.className, method: x.method, helpers: [], composedMethod }) }));
  const same = run(text), nothing = run(`${x.method}() {}`);
  console.log(x.ref, `reference ${same.cases - same.mismatches.length}/${same.cases}`, `no-op ${nothing.cases - nothing.mismatches.length}/${nothing.cases}`);
}
