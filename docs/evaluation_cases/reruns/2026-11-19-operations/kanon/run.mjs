// remove and bstGet recorded in Kanon (this directory): re-sent with the same run_payload, compared
// with the generated requests' edits and adopted code (../runs/factor3/gen-<task>/), and evaluated on
// the same held-out inputs as the main results (../refs/<task>.mjs).
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-19-operations/kanon/run.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const opDir = join(here, '..');
const root = join(here, '../../../../..');
const sha = (p) => createHash('sha256').update(fs.readFileSync(join(root, p))).digest('hex');
const dist = execFileSync('sh', ['-c', 'cd external/escher-ts && find dist -type f -print0 | sort -z | xargs -0 shasum -a 256'], { cwd: root, encoding: 'utf8' });
const before = JSON.parse(fs.readFileSync(join(here, 'state-before-launch.json'), 'utf8'));
const pinned = {
  run_payload_unchanged: sha('target/debug/examples/run_payload') === before.run_payload_sha256,
  server_unchanged_after_kanon: sha('target/debug/refsyn') === before.refsyn_server_sha256,
  adapter_unchanged: sha('runtime/refsyn-escher-adapter.mjs') === before.adapter_sha256,
  escher_dist_all_files_unchanged: dist === fs.readFileSync(join(opDir, '../2026-11-19-restructuring-eval/escher-ts-dist.sha256'), 'utf8'),
};
if (!Object.values(pinned).every(Boolean)) { console.log(JSON.stringify(pinned)); throw new Error('the pinned state does not hold; not running'); }
const childEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ESCHER|REFSYN)_/.test(k)));
const kinds = (call) => call.operations.map((o) => `${o.editType}:${o.label}`).join('+');
const classes = { remove: 'Node', bstGet: 'BNode' };
const results = { pinned, tasks: {} };
for (const task of ['remove', 'bstGet']) {
  const kanonReq = JSON.parse(fs.readFileSync(join(here, `${task}-request.json`), 'utf8'));
  const genReq = JSON.parse(fs.readFileSync(join(opDir, 'requests', `${task}.json`), 'utf8'));
  const p = spawnSync(join(root, 'target/debug/examples/run_payload'), [join(here, `${task}-request.json`)], { cwd: root, env: childEnv, encoding: 'utf8', maxBuffer: 1 << 26 });
  const response = JSON.parse(/HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout)[2]);
  fs.writeFileSync(join(here, `${task}-resend-response.json`), JSON.stringify(response, null, 1));
  const kanonResp = JSON.parse(fs.readFileSync(join(here, `${task}-response.json`), 'utf8'));
  const genResp = JSON.parse(fs.readFileSync(join(opDir, 'runs/factor3', `gen-${task}`, 'response.json'), 'utf8'));
  const same = (a, b) => JSON.stringify(a.code) === JSON.stringify(b.code) && a.composed_method_code === b.composed_method_code;
  const c = JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28,
    input: JSON.stringify({ reference: join(opDir, 'refs', `${task}.mjs`), className: classes[task], method: task, helpers: response.code, composedMethod: response.composed_method_code }) }));
  const row = {
    kanon_calls: kanonReq.method_calls.length,
    edit_kinds_same_as_generated: kanonReq.method_calls.map((m, i) => kinds(m) === kinds(genReq.method_calls[i])),
    argument_types: kanonReq.method_calls.map((m) => m.argumentTypes), generated_argument_types: genReq.method_calls.map((m) => m.argumentTypes),
    validation: response.validation, same_code_as_kanon_response: same(response, kanonResp), same_code_as_generated: same(response, genResp),
    holes: (response.escher_results ?? []).map((e) => (e.rendered ?? '').split('=\n').pop().trim()),
    evaluation: { cases: c.cases, match: c.cases - c.mismatches.length },
  };
  results.tasks[task] = row;
  console.log(task, JSON.stringify({ ...row, holes: row.holes.map((h) => h.slice(0, 160)), evaluation: `${row.evaluation.match}/${row.evaluation.cases}` }));
}
const b = JSON.parse(fs.readFileSync(join(here, 'bstGet-end-heap-before-synthesis.json'), 'utf8')).edges;
const a = JSON.parse(fs.readFileSync(join(here, 'bstGet-end-heap-after-synthesis.json'), 'utf8')).edges;
results.bstGet_heap_unchanged_by_running = JSON.stringify(a) === JSON.stringify(b);
console.log('bstGet heap unchanged by running:', results.bstGet_heap_unchanged_by_running);
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(results, null, 1));
