// Experiment S of ../PREREGISTRATION.md: re-sends the swapAfter request recorded in Kanon
// (../../2026-11-24-paper-four-more/kanon/swapAfter-request.json) once to the run_payload copy given
// in BIN (ESCHER_*/REFSYN_* removed), compares the code with the saved Kanon response and the
// 2026-11-24 resend, and evaluates on ../../2026-11-24-paper-four-more/refs/swapAfter(-excluded).mjs.
// Usage (repository root): BIN=<run_payload copy> node docs/evaluation_cases/reruns/2026-11-25-swap-adjacent/swapAfter-resend/run.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const prev = join(here, '../../2026-11-24-paper-four-more');
const root = join(here, '../../../../..');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ESCHER|REFSYN)_/.test(k)));
const t0 = Date.now();
const p = spawnSync(process.env.BIN, [join(prev, 'kanon/swapAfter-request.json')], { cwd: root, env, encoding: 'utf8', maxBuffer: 1 << 26 });
const seconds = (Date.now() - t0) / 1000;
const response = JSON.parse(/HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout)[2]);
fs.writeFileSync(join(here, 'swapAfter-resend-response.json'), JSON.stringify(response, null, 1));
const same = (a, b) => JSON.stringify(a.code) === JSON.stringify(b.code) && a.composed_method_code === b.composed_method_code;
const load = (f) => JSON.parse(fs.readFileSync(join(prev, f), 'utf8'));
const cmp = (suffix) => {
  const r = JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, env,
    input: JSON.stringify({ reference: join(prev, 'refs', `swapAfter${suffix}.mjs`), className: 'Node', method: 'swapAfter', helpers: response.code, composedMethod: response.composed_method_code }) }));
  return `${r.cases - r.mismatches.length}/${r.cases}`;
};
const result = {
  bin_sha256: createHash('sha256').update(fs.readFileSync(process.env.BIN)).digest('hex'),
  request_sha256: createHash('sha256').update(fs.readFileSync(join(prev, 'kanon/swapAfter-request.json'))).digest('hex'),
  seconds, validation: response.validation,
  same_code_as_kanon_response: same(response, load('kanon/swapAfter-response.json')),
  same_code_as_2026_11_24_resend: same(response, load('kanon/swapAfter-resend-response.json')),
  same_code_as_2026_11_24_generated_main: same(response, load('responses/main/swapAfter.json')),
  heldout: response.validation?.status === 'passed' ? cmp('') : null,
  excluded: response.validation?.status === 'passed' ? cmp('-excluded') : null,
};
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(result, null, 1));
console.log(JSON.stringify(result));
