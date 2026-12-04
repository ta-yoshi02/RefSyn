// The dllPushBack, addLeftmost and addRightmost requests recorded in Kanon (this directory), re-sent
// with the same run_payload and evaluated on the same inputs as ../run.mjs; also compared with the
// generated condition-D requests (edit kinds/order and the adopted code).
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-19-pointer-structures/kanon/run.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classNameOf } from '../inputs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const evalDir = join(here, '..');
const root = join(here, '../../../../..');
const sha = (p) => createHash('sha256').update(fs.readFileSync(join(root, p))).digest('hex');
const dist = execFileSync('sh', ['-c', 'cd external/escher-ts && find dist -type f -print0 | sort -z | xargs -0 shasum -a 256'], { cwd: root, encoding: 'utf8' });
const before = JSON.parse(fs.readFileSync(join(here, 'state-before-launch.json'), 'utf8'));
const pinned = {
  run_payload_unchanged: sha('target/debug/examples/run_payload') === before.run_payload_sha256,
  server_unchanged_after_kanon: sha('target/debug/refsyn') === before.refsyn_server_sha256,
  adapter_unchanged: sha('runtime/refsyn-escher-adapter.mjs') === before.adapter_sha256,
  escher_dist_all_files_unchanged: dist === fs.readFileSync(join(evalDir, '../2026-11-19-restructuring-eval/escher-ts-dist.sha256'), 'utf8'),
};
if (!Object.values(pinned).every(Boolean)) { console.log(JSON.stringify(pinned)); throw new Error('the pinned state does not hold; not running'); }
const childEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ESCHER|REFSYN)_/.test(k)));
const kinds = (call) => call.operations.map((o) => `${o.editType}${o.label ? ':' + (o.isLiteral ? 'literal' : o.label) : ''}`).join('+');
const results = { pinned, tasks: {} };
for (const task of ['dllPushBack', 'addLeftmost', 'addRightmost']) {
  const kanonReq = JSON.parse(fs.readFileSync(join(here, `${task}-request.json`), 'utf8'));
  const genReq = JSON.parse(fs.readFileSync(join(evalDir, 'requests', `${task}.json`), 'utf8'));
  const p = spawnSync(join(root, 'target/debug/examples/run_payload'), [join(here, `${task}-request.json`)], { cwd: root, env: childEnv, encoding: 'utf8', maxBuffer: 1 << 26 });
  const response = JSON.parse(/HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout)[2]);
  fs.writeFileSync(join(here, `${task}-resend-response.json`), JSON.stringify(response, null, 1));
  const kanonResp = JSON.parse(fs.readFileSync(join(here, `${task}-response.json`), 'utf8'));
  const genResp = JSON.parse(fs.readFileSync(join(evalDir, 'responses', `D-${task}-1.json`), 'utf8'));
  const same = (a, b) => JSON.stringify(a.code) === JSON.stringify(b.code) && a.composed_method_code === b.composed_method_code;
  const c = JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28,
    input: JSON.stringify({ reference: join(evalDir, `ref-${task}.mjs`), className: classNameOf(task), method: task, helpers: response.code, composedMethod: response.composed_method_code }) }));
  const row = {
    kanon_calls: kanonReq.method_calls.length,
    edit_kinds_same_as_generated: kanonReq.method_calls.map((m, i) => kinds(m) === kinds(genReq.method_calls[i])),
    arguments_same_as_generated: kanonReq.method_calls.map((m, i) => JSON.stringify(m.arguments) === JSON.stringify(genReq.method_calls[i].arguments)),
    validation: response.validation, same_code_as_kanon_response: same(response, kanonResp), same_code_as_generated_D: same(response, genResp),
    evaluation: { cases: c.cases, match: c.cases - c.mismatches.length, mismatch_cases: c.mismatches.map((m) => m.case) },
  };
  results.tasks[task] = row;
  console.log(task, JSON.stringify({ ...row, evaluation: `${row.evaluation.match}/${row.evaluation.cases}` }));
}
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(results, null, 1));
