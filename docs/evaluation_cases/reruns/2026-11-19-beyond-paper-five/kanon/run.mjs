// The insertBeforeLast and dllPopBack requests recorded in Kanon (this directory, main and positive
// demonstrations), re-sent with the same run_payload; the generated requests (../requests and
// ../dev/requests-positive) are re-sent with it too, so both are compared under the current
// implementation. Adopted methods are evaluated on the held-out inputs of ../refs/<task>.mjs.
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-19-beyond-paper-five/kanon/run.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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

const send = (path) => {
  const p = spawnSync(join(root, 'target/debug/examples/run_payload'), [path], { cwd: root, env: childEnv, encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = /HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout);
  return { status: Number(m[1]), body: JSON.parse(m[2]) };
};
const kinds = (call) => call.operations.map((o) => `${o.editType}${o.label ? ':' + (o.isLiteral ? 'literal' : o.label) : ''}`).join('+');
// Edges as (from, field, to) with ids renamed by first appearance, so equal edits on equal structures compare equal.
const shape = (call) => {
  const names = new Map();
  const n = (id) => (id == null ? null : (names.has(id) || names.set(id, `o${names.size}`), names.get(id)));
  n(call.receiverObject);
  return call.operations.map((o) => [o.editType, n(o.id), n(o.from), n(o.to), n(o.oldTo), n(o.newTo), o.isLiteral ? 'literal' : o.label]);
};
const duplicates = (c) => { const ids = c.objects.map((o) => o.id); return [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))]; };
const holes = (body) => (body.escher_results || []).map((e) => ({ name: e.name, success: e.success, term: e.rendered || e.error }));
const sameCode = (a, b) => JSON.stringify(a.code) === JSON.stringify(b.code) && a.composed_method_code === b.composed_method_code;
const evaluate = (task, body) => {
  if (body.validation?.status !== 'passed') return null;
  const c = JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28,
    input: JSON.stringify({ reference: join(evalDir, 'refs', `${task}.mjs`), className: task === 'dllPopBack' ? 'DNode' : 'Node', method: task,
      helpers: body.code, composedMethod: body.composed_method_code }) }));
  return { cases: c.cases, match: c.cases - c.mismatches.length, mismatch_cases: c.mismatches.map((m) => m.case) };
};

const results = { pinned, runs: {} };
for (const task of ['insertBeforeLast', 'dllPopBack']) {
  for (const [version, dir] of [['main', 'requests'], ['positive', 'dev/requests-positive']]) {
    const name = `${task}-${version}`;
    const kanonPath = join(here, `${name}-request.json`);
    const genPath = join(evalDir, dir, `${task}.json`);
    const kanonReq = JSON.parse(fs.readFileSync(kanonPath, 'utf8'));
    const genReq = JSON.parse(fs.readFileSync(genPath, 'utf8'));
    const kanon = send(kanonPath);
    const gen = send(genPath);
    fs.writeFileSync(join(here, `${name}-resend-response.json`), JSON.stringify(kanon, null, 1));
    fs.writeFileSync(join(here, `${name}-generated-resend-response.json`), JSON.stringify(gen, null, 1));
    const kanonResp = JSON.parse(fs.readFileSync(join(here, `${name}-response.json`), 'utf8'));
    const row = {
      calls: kanonReq.method_calls.length,
      edit_kinds_same_as_generated: kanonReq.method_calls.map((m, i) => kinds(m) === kinds(genReq.method_calls[i])),
      edit_endpoints_same_as_generated: kanonReq.method_calls.map((m, i) => JSON.stringify(shape(m)) === JSON.stringify(shape(genReq.method_calls[i]))),
      arguments_same_as_generated: kanonReq.method_calls.map((m, i) => JSON.stringify(m.arguments) === JSON.stringify(genReq.method_calls[i].arguments)),
      self_loop_edges_in_kanon_request: kanonReq.method_calls.map((m) => m.operations.filter((o) => o.editType === 'addEdge' && o.from === o.to).length),
      duplicate_ids_in_kanon_validation_cases: kanonReq.validation.cases.map(duplicates),
      kanon: { http_status: kanon.status, validation: kanon.body.validation?.status, info: kanon.body.list_environment_info ?? null, holes: holes(kanon.body),
        same_code_as_kanon_response: 'http_status' in kanonResp ? JSON.stringify(kanonResp.body) === JSON.stringify(kanon.body) : sameCode(kanon.body, kanonResp),
        evaluation: evaluate(task, kanon.body) },
      generated: { http_status: gen.status, validation: gen.body.validation?.status, holes: holes(gen.body), evaluation: evaluate(task, gen.body) },
      same_code_kanon_vs_generated: kanon.body.validation?.status === 'passed' ? sameCode(kanon.body, gen.body) : null,
    };
    results.runs[name] = row;
    const ev = (e) => (e ? `${e.match}/${e.cases}` : '—');
    console.log(name, JSON.stringify({ kinds: row.edit_kinds_same_as_generated, endpoints: row.edit_endpoints_same_as_generated, kanon: [kanon.status, row.kanon.validation, ev(row.kanon.evaluation)], generated: [gen.status, row.generated.validation, ev(row.generated.evaluation)], same: row.same_code_kanon_vs_generated }));
  }
}
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(results, null, 1));
