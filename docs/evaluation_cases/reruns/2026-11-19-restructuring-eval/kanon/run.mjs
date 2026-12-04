// The swapFirstTwo and moveToFront requests recorded in Kanon (this directory), re-sent with the
// same run_payload and evaluated on the same inputs as ../run.mjs (main and outside the precondition).
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-19-restructuring-eval/kanon/run.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tasks } from '../inputs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const evalDir = join(here, '..');
const root = join(here, '../../../../..');
const sha = (p) => createHash('sha256').update(fs.readFileSync(join(root, p))).digest('hex');
const dist = execFileSync('sh', ['-c', 'cd external/escher-ts && find dist -type f -print0 | sort -z | xargs -0 shasum -a 256'], { cwd: root, encoding: 'utf8' });
const before = JSON.parse(fs.readFileSync(join(here, 'state-before-launch.json'), 'utf8'));
const pinned = {
  run_payload_unchanged: sha('target/debug/examples/run_payload') === before.run_payload_sha256,
  adapter_unchanged: sha('runtime/refsyn-escher-adapter.mjs') === before.adapter_sha256,
  escher_dist_all_files_unchanged: dist === fs.readFileSync(join(evalDir, 'escher-ts-dist.sha256'), 'utf8'),
};
if (!Object.values(pinned).every(Boolean)) { console.log(JSON.stringify(pinned)); throw new Error('the pinned state does not hold; not running'); }

const childEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ESCHER|REFSYN)_/.test(k)));
const classify = (r) => {
  const counts = { match: r.cases - r.mismatches.length, mismatch: 0, exception: 0, timeout: 0 };
  for (const m of r.mismatches) {
    const actual = m.actual?.outcome ?? {}, expected = m.expected?.outcome ?? {};
    counts['timedOut' in actual ? 'timeout' : ('threw' in actual && !('threw' in expected)) ? 'exception' : 'mismatch'] += 1;
  }
  return { cases: r.cases, ...counts, mismatch_cases: r.mismatches.map((m) => m.case) };
};
const results = { pinned, tasks: {} };
for (const task of ['swapFirstTwo', 'moveToFront']) {
  const p = spawnSync(join(root, 'target/debug/examples/run_payload'), [join(here, `${task}-request.json`)], { cwd: root, env: childEnv, encoding: 'utf8', maxBuffer: 1 << 26 });
  const response = JSON.parse(/HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout)[2]);
  fs.writeFileSync(join(here, `${task}-resend-response.json`), JSON.stringify(response, null, 1));
  const kanon = JSON.parse(fs.readFileSync(join(here, `${task}-response.json`), 'utf8'));
  const generated = JSON.parse(fs.readFileSync(join(evalDir, 'responses', `${task}.json`), 'utf8'));
  const same = (a, b) => JSON.stringify(a.code) === JSON.stringify(b.code) && a.composed_method_code === b.composed_method_code;
  const row = { validation: response.validation, same_code_as_kanon_response: same(response, kanon), same_code_as_generated_demonstrations: same(response, generated) };
  if (response.validation?.status === 'passed') {
    for (const which of ['main', 'outside']) {
      row[which] = classify(JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28,
        input: JSON.stringify({ reference: join(evalDir, `ref-${task}-${which}.mjs`), className: tasks[task].className, method: task, helpers: response.code, composedMethod: response.composed_method_code }) })));
    }
  }
  results.tasks[task] = row;
  console.log(task, JSON.stringify({ validation: row.validation?.status, same_as_kanon: row.same_code_as_kanon_response, same_as_generated: row.same_code_as_generated_demonstrations,
    main: row.main && `${row.main.match}/${row.main.cases} (${row.main.mismatch}/${row.main.exception}/${row.main.timeout})`, outside: row.outside && `${row.outside.match}/${row.outside.cases} (${row.outside.mismatch}/${row.outside.exception}/${row.outside.timeout})` }));
}
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(results, null, 1));
