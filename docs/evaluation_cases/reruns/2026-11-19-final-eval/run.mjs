// Final evaluation (PREREGISTRATION.md): checks the pinned state, re-sends the requests saved from
// Kanon with run_payload, and compares the adopted methods with the references on inputs.mjs.
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-19-final-eval/run.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const kanon = join(here, '../2026-11-19-kanon-boundary');
const sha = (p) => createHash('sha256').update(fs.readFileSync(join(root, p))).digest('hex');
const env = JSON.parse(fs.readFileSync(join(kanon, 'state/environment.json'), 'utf8'));

const diff = execFileSync('git', ['diff', '7fcebff', '--', 'src', 'runtime', 'Cargo.toml', 'Cargo.lock'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const pinned = {
  tracked_diff_matches: diff === fs.readFileSync(join(kanon, 'state/refsyn-tracked.diff'), 'utf8'),
  adapter_matches: sha('runtime/refsyn-escher-adapter.mjs') === env.adapter_sha256,
  escher_dist_matches: sha('external/escher-ts/dist/index.js') === env.escher_ts_dist_index_sha256,
};
const before = JSON.parse(fs.readFileSync(join(here, 'state-before-run.json'), 'utf8'));
pinned.run_payload_unchanged = sha('target/debug/examples/run_payload') === before.run_payload_sha256;
if (!Object.values(pinned).every(Boolean)) { console.log(JSON.stringify(pinned)); throw new Error('the pinned state does not hold; not running'); }

const childEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ESCHER|REFSYN)_/.test(k)));
const results = { pinned, methods: {} };
for (const method of ['append', 'popBack']) {
  const p = spawnSync(join(root, 'target/debug/examples/run_payload'), [join(kanon, `${method}-request.json`)], { cwd: root, env: childEnv, encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = /HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout);
  const response = JSON.parse(m[2]);
  fs.writeFileSync(join(here, `${method}-resend-response.json`), JSON.stringify(response, null, 1));
  const saved = JSON.parse(fs.readFileSync(join(kanon, `${method}-response.json`), 'utf8'));
  const sameAsKanon = JSON.stringify(response.code) === JSON.stringify(saved.code) && response.composed_method_code === saved.composed_method_code;
  const compare = (r) => JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26,
    input: JSON.stringify({ reference: join(here, `ref-${method}.mjs`), className: 'Node', method, helpers: r.code, composedMethod: r.composed_method_code }) }));
  const row = { http: Number(m[1]), validation: response.validation, same_code_as_kanon_response: sameAsKanon,
    holes: (response.escher_results ?? []).map((e) => ({ name: e.name, term: (e.rendered ?? '').split('=\n').pop().trim() })) };
  if (response.validation?.status === 'passed') {
    const c = compare(response);
    row.resend = { agree: c.cases - c.mismatches.length, cases: c.cases, mismatches: c.mismatches.map((x) => x.case) };
    if (!sameAsKanon) { const k = compare(saved); row.kanon_response = { agree: k.cases - k.mismatches.length, cases: k.cases, mismatches: k.mismatches.map((x) => x.case) }; }
  }
  results.methods[method] = row;
  console.log(method, JSON.stringify({ validation: row.validation?.status, same_code_as_kanon_response: sameAsKanon, resend: row.resend && `${row.resend.agree}/${row.resend.cases}`, kanon: row.kanon_response && `${row.kanon_response.agree}/${row.kanon_response.cases}` }));
}
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(results, null, 1));
