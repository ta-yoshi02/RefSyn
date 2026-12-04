// The popFront, removeAfter, swapAfter and concat requests recorded in Kanon (this directory),
// re-sent with the same run_payload and evaluated on the same inputs as experiment A of
// ../PREREGISTRATION.md (refs/<method>.mjs: inputs satisfying the precondition; refs/<method>-excluded.mjs:
// inputs outside it, counted separately). Also compares
//   - the code with the Kanon response and with the generated demonstrations (../responses/main/),
//   - the edits of each call with the generated demonstrations (../requests/main/), naming objects by `val`,
//   - the end-of-program object graph that Kanon showed after reflecting the code
//     (<method>-end-heap-after-synthesis.json) with the same program run on the reference implementation.
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-24-paper-four-more/kanon/run.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { methods, classSource } from '../programs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const evalDir = join(here, '..');
const root = join(here, '../../../../..');
const sha = (p) => createHash('sha256').update(fs.readFileSync(join(root, p))).digest('hex');
const dist = execFileSync('sh', ['-c', 'cd external/escher-ts && find dist -type f -print0 | sort -z | xargs -0 shasum -a 256'], { cwd: root, encoding: 'utf8' });
const before = JSON.parse(fs.readFileSync(join(here, 'state-before-launch.json'), 'utf8'));
const pinned = {
  refsyn_server_unchanged: sha('target/debug/refsyn') === before.refsyn_server_sha256,
  run_payload_unchanged: sha('target/debug/examples/run_payload') === before.run_payload_sha256,
  adapter_unchanged: sha('runtime/refsyn-escher-adapter.mjs') === before.adapter_sha256,
  escher_bridge_rs_unchanged: sha('src/escher_bridge.rs') === before.escher_bridge_rs_sha256,
  escher_dist_all_files_unchanged: dist === fs.readFileSync(join(here, 'escher-ts-dist.sha256'), 'utf8'),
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

// Edits of each call with objects named by their `val` (taken from the validation pre-state).
const valueEdits = (request) => request.method_calls.map((call, k) => {
  const vals = Object.fromEntries(request.validation.cases[k].objects.map((o) => [o.id, o.fields.val]));
  const v = (id) => (id === undefined ? undefined : vals[id] ?? id);
  return {
    receiver: v(call.receiverObject), args: call.arguments.map((a) => (call.argumentTypes[call.arguments.indexOf(a)] === 'Ptr' ? v(a) : a)),
    edits: call.operations.map((o) => [o.editType, v(o.from), v(o.oldTo ?? o.to), v(o.newTo), o.label].filter((x) => x !== undefined)),
    pre_state: request.validation.cases[k].objects.map((o) => `${o.fields.val}->${o.fields.next ? vals[o.fields.next.ref] : 'null'}`),
  };
});
const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// End-of-program structure: run the Kanon program (top-level part of <method>-source-after.json)
// with the reference class and compare with the graph Kanon showed on the last line (`val` names objects).
const referenceEnd = (name, source) => {
  const main = source.slice(source.indexOf('function cons('));
  const vars = [...main.matchAll(/^let (\w+) =/gm)].map((m) => m[1]);
  const created = [];
  const run = new Function(`${classSource(name)}\n${main.replace('return n;', 'created.push(n); return n;')}\nreturn { ${vars.join(', ')} };`.replace(/^/, 'const created = arguments[0];\n'));
  const env = run(created);
  const reachable = new Set();
  const visit = (o) => { if (o && !reachable.has(o)) { reachable.add(o); visit(o.next); } };
  Object.values(env).forEach(visit);
  return {
    variables: Object.fromEntries(Object.entries(env).map(([k, o]) => [k, o?.val ?? null])),
    next: Object.fromEntries(created.map((o) => [o.val, o.next ? o.next.val : null])),
    reachable: [...reachable].map((o) => o.val),
  };
};
const kanonEnd = (heap) => {
  const val = {}, next = {}, variables = {};
  for (const e of heap.edges) {
    const m = /^(\S+)\(Node\) -val-> \S+\((-?\d+)\)$/.exec(e);
    if (m) val[m[1]] = Number(m[2]);
  }
  for (const e of heap.edges) {
    let m = /^(\S+)\(Node\) -next-> (\S+)\(Node\)$/.exec(e);
    if (m) next[val[m[1]]] = val[m[2]];
    m = /^var (\w+) -\w+-> (\S+)\(Node\)$/.exec(e);
    if (m) variables[m[1]] = val[m[2]];
  }
  for (const id in val) if (!(val[id] in next)) next[val[id]] = null;
  return { variables, next, shown: Object.values(val) };
};

const results = { pinned, tasks: {} };
for (const task of ['popFront', 'removeAfter', 'swapAfter', 'concat']) {
  const p = spawnSync(join(root, 'target/debug/examples/run_payload'), [join(here, `${task}-request.json`)], { cwd: root, env: childEnv, encoding: 'utf8', maxBuffer: 1 << 26 });
  const response = JSON.parse(/HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout)[2]);
  fs.writeFileSync(join(here, `${task}-resend-response.json`), JSON.stringify(response, null, 1));
  const kanon = JSON.parse(fs.readFileSync(join(here, `${task}-response.json`), 'utf8'));
  const generated = JSON.parse(fs.readFileSync(join(evalDir, 'responses/main', `${task}.json`), 'utf8'));
  const same = (a, b) => JSON.stringify(a.code) === JSON.stringify(b.code) && a.composed_method_code === b.composed_method_code;
  const kReq = valueEdits(JSON.parse(fs.readFileSync(join(here, `${task}-request.json`), 'utf8')));
  const gReq = valueEdits(JSON.parse(fs.readFileSync(join(evalDir, 'requests/main', `${task}.json`), 'utf8')));
  const sourceAfter = JSON.parse(fs.readFileSync(join(here, `${task}-source-after.json`), 'utf8'));
  const ref = referenceEnd(task, sourceAfter.source);
  const shown = kanonEnd(JSON.parse(fs.readFileSync(join(here, `${task}-end-heap-after-synthesis.json`), 'utf8')));
  const row = {
    kanon_lastSynthesis: sourceAfter.lastSynthesis,
    validation: response.validation,
    same_code_as_kanon_response: same(response, kanon),
    same_code_as_generated_demonstrations: same(response, generated),
    kanon_response_same_code_as_generated: same(kanon, generated),
    edits_same_as_generated: kReq.every((c, k) => JSON.stringify(c.edits) === JSON.stringify(gReq[k].edits)),
    receivers_and_args_same_as_generated: kReq.every((c, k) => c.receiver === gReq[k].receiver && JSON.stringify(c.args) === JSON.stringify(gReq[k].args)),
    pre_states_same_as_generated_as_sets: kReq.every((c, k) => sameSet(c.pre_state, gReq[k].pre_state)),
    pre_states_same_object_order_as_generated: kReq.every((c, k) => JSON.stringify(c.pre_state) === JSON.stringify(gReq[k].pre_state)),
    kanon_edits: kReq.map((c) => c.edits),
    end_of_program: {
      reference: ref, kanon_shown: shown,
      variables_match: JSON.stringify(Object.entries(ref.variables).sort()) === JSON.stringify(Object.entries(shown.variables).sort()),
      every_shown_object_matches_reference: shown.shown.every((v) => shown.next[v] === ref.next[v]),
      every_object_reachable_from_variables_shown: ref.reachable.every((v) => shown.shown.includes(v)),
      reference_objects_not_shown: Object.keys(ref.next).map(Number).filter((v) => !shown.shown.includes(v)),
    },
  };
  if (response.validation?.status === 'passed') {
    for (const [which, suffix] of [['main', ''], ['outside', '-excluded']]) {
      row[which] = classify(JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28,
        input: JSON.stringify({ reference: join(evalDir, 'refs', `${task}${suffix}.mjs`), className: 'Node', method: task, helpers: response.code, composedMethod: response.composed_method_code }) })));
    }
  }
  results.tasks[task] = row;
  const e = row.end_of_program;
  console.log(task, JSON.stringify({ validation: row.validation?.status, same_as_kanon: row.same_code_as_kanon_response, same_as_generated: row.same_code_as_generated_demonstrations,
    edits_same: row.edits_same_as_generated, pre_states_same_sets: row.pre_states_same_as_generated_as_sets, pre_state_order_same: row.pre_states_same_object_order_as_generated,
    main: row.main && `${row.main.match}/${row.main.cases} (${row.main.mismatch}/${row.main.exception}/${row.main.timeout})`, outside: row.outside && `${row.outside.match}/${row.outside.cases} (${row.outside.mismatch}/${row.outside.exception}/${row.outside.timeout})`,
    end: [e.variables_match, e.every_shown_object_matches_reference, e.every_object_reachable_from_variables_shown, e.reference_objects_not_shown] }));
}
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(results, null, 1));
