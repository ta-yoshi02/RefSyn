// Evaluation of PLAN.md: checks the pinned state, re-sends each fixed request with run_payload and
// compares the adopted method with the reference on the main and outside-precondition inputs.
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-19-restructuring-eval/run.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tasks } from './inputs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const runs = join(here, '..');
const state = join(runs, '2026-11-19-kanon-boundary/state');
const sha = (p) => createHash('sha256').update(fs.readFileSync(join(root, p))).digest('hex');
const env = JSON.parse(fs.readFileSync(join(state, 'environment.json'), 'utf8'));
const before = JSON.parse(fs.readFileSync(join(here, 'state-before-run.json'), 'utf8'));
const diff = execFileSync('git', ['diff', '7fcebff', '--', 'src', 'runtime', 'Cargo.toml', 'Cargo.lock'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const pinned = {
  tracked_diff_matches: diff === fs.readFileSync(join(state, 'refsyn-tracked.diff'), 'utf8'),
  adapter_matches: sha('runtime/refsyn-escher-adapter.mjs') === env.adapter_sha256,
  escher_dist_matches: sha('external/escher-ts/dist/index.js') === env.escher_ts_dist_index_sha256,
  run_payload_unchanged: sha('target/debug/examples/run_payload') === before.run_payload_sha256,
};
if (!Object.values(pinned).every(Boolean)) { console.log(JSON.stringify(pinned)); throw new Error('the pinned state does not hold; not running'); }

const requests = {
  rotateRight3: ['2026-10-15-rotate-right-494d6d4/rotateRight/raw_request.json', 'rotateRight'],
  rotateRight4: ['2026-10-15-rotate-right-4demos-494d6d4/rotateRight/raw_request.json', 'rotateRight'],
  rotateLeft: ['2026-10-30-new-cases/rotateLeft/raw_request.json', 'rotateLeft'],
  swapChildren: ['2026-10-30-new-cases/swapChildren/raw_request.json', 'swapChildren'],
  swapFirstTwo: ['2026-11-19-beyond-paper-five/requests/swapFirstTwo.json', 'swapFirstTwo'],
  moveToFront: ['2026-11-19-operations/requests/moveToFront.json', 'moveToFront'],
};
const childEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ESCHER|REFSYN)_/.test(k)));
const classify = (r) => {
  const counts = { match: r.cases - r.mismatches.length, mismatch: 0, exception: 0, timeout: 0 };
  const lists = { mismatch: [], exception: [], timeout: [] };
  for (const m of r.mismatches) {
    const actual = m.actual?.outcome ?? {}, expected = m.expected?.outcome ?? {};
    const kind = 'timedOut' in actual ? 'timeout' : ('threw' in actual && !('threw' in expected)) ? 'exception' : 'mismatch';
    counts[kind] += 1; lists[kind].push(m.case);
  }
  return { cases: r.cases, ...counts, ...Object.fromEntries(Object.entries(lists).map(([k, v]) => [`${k}_cases`, v])) };
};
const results = { pinned, tasks: {} };
fs.mkdirSync(join(here, 'responses'), { recursive: true });
for (const [task, [request, method]] of Object.entries(requests)) {
  const started = Date.now();
  const p = spawnSync(join(root, 'target/debug/examples/run_payload'), [join(runs, request)], { cwd: root, env: childEnv, encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = /HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout);
  const response = m ? JSON.parse(m[2]) : {};
  fs.writeFileSync(join(here, 'responses', `${task}.json`), JSON.stringify(response, null, 1));
  const row = { request, http: m ? Number(m[1]) : null, seconds: (Date.now() - started) / 1000, validation: response.validation ?? null,
    holes: (response.escher_results ?? []).map((e) => ({ name: e.name, success: e.success, term: (e.rendered ?? '').split('=\n').pop().trim() || null, error: e.error ?? null })) };
  if (response.validation?.status === 'passed') {
    for (const which of ['main', 'outside']) {
      const r = JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28,
        input: JSON.stringify({ reference: join(here, `ref-${task}-${which}.mjs`), className: tasks[task].className, method, helpers: response.code, composedMethod: response.composed_method_code }) }));
      row[which] = classify(r);
    }
    row.code = [...response.code, response.composed_method_code];
  } else {
    row.outcome = 'synthesis failed';
  }
  results.tasks[task] = row;
  const brief = (x) => x && `${x.match}/${x.cases} (mismatch ${x.mismatch}, exception ${x.exception}, timeout ${x.timeout})`;
  console.log(task, JSON.stringify({ validation: row.validation?.status ?? row.outcome, main: brief(row.main), outside: brief(row.outside) }));
}
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(results, null, 1));
