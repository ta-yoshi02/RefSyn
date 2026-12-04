// The swapAdjacent requests recorded in Kanon (K1 = all calls a.val first, K2 = call 2 b.val first;
// this directory), re-sent with the run_payload copy in BIN (ESCHER_*/REFSYN_* removed) and evaluated
// on the inputs of ../PREREGISTRATION.md. Compares
//   - the code with the Kanon response and with the generated variant (../responses/main/<variant>.json),
//   - the edits of each call with the generated variant (objects mapped main-call<k>-FunctionDeclaration1-new1
//     -> main-new<k>; a new literal is compared by its label),
//   - the end-of-program graph Kanon showed after reflecting the code with the same program run on the
//     reference class (nodes named by creation position k, so val changes are visible).
// Usage (repository root): BIN=<run_payload copy> node docs/evaluation_cases/reruns/2026-11-25-swap-adjacent/kanon/run.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classSource, MAIN_VALUES, MAIN_INDICES } from '../programs.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const evalDir = join(here, '..');
const root = join(here, '../../../../..');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ESCHER|REFSYN)_/.test(k)));
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const TASKS = { K1: 'new-ab-ab-ab', K2: 'new-ab-ba-ab' };
const mapId = (id) => (typeof id === 'string' ? id.replace(/^main-call(\d+)-FunctionDeclaration1-new1/, 'main-new$1') : id);
const norm = (request) => request.method_calls.map((call) => {
  const lit = Object.fromEntries(call.operations.filter((o) => o.editType === 'addNode').map((o) => [o.id, `literal ${o.label}`]));
  return { receiver: mapId(call.receiverObject), args: call.arguments,
    edits: call.operations.filter((o) => o.editType !== 'addNode').map((o) => [o.editType, mapId(o.from), mapId(o.oldTo), lit[o.newTo] ?? mapId(o.newTo), o.label]) };
});
const preStates = (request) => request.validation.cases.map((c) => c.objects.map((o) => `${mapId(o.id)}:${o.fields.val}->${o.fields.next ? mapId(o.fields.next.ref) : 'null'}`).sort());
const same = (a, b) => JSON.stringify(a.code) === JSON.stringify(b.code) && a.composed_method_code === b.composed_method_code;
const classify = (r) => ({ cases: r.cases, match: r.cases - r.mismatches.length, mismatch_cases: r.mismatches.map((m) => m.case) });

// reference end state: node k (1-based creation position of the list) -> [val, next k]
const Node = new Function(`${classSource('swapAdjacent')}\nreturn Node;`)();
const nodes = MAIN_VALUES.map((v) => { const n = new Node(); n.val = v; return n; });
nodes.forEach((n, i) => { n.next = nodes[i + 1] ?? null; });
MAIN_INDICES.forEach((i) => nodes[0].swapAdjacent(i));
const refEnd = Object.fromEntries(nodes.map((n, i) => [`main-new${i + 1}`, [n.val, n.next ? `main-new${nodes.indexOf(n.next) + 1}` : null]]));

const results = { bin_sha256: createHash('sha256').update(fs.readFileSync(process.env.BIN)).digest('hex'), state_before: read(join(here, 'state-before-launch.json')), tasks: {} };
for (const [task, variant] of Object.entries(TASKS)) {
  const t0 = Date.now();
  const p = spawnSync(process.env.BIN, [join(here, `${task}-request.json`)], { cwd: root, env, encoding: 'utf8', maxBuffer: 1 << 26 });
  const seconds = (Date.now() - t0) / 1000;
  const response = JSON.parse(/HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout)[2]);
  fs.writeFileSync(join(here, `${task}-resend-response.json`), JSON.stringify(response, null, 1));
  const kanonReq = read(join(here, `${task}-request.json`)), genReq = read(join(evalDir, 'requests/main', `${variant}.json`));
  const kanon = read(join(here, `${task}-response.json`)), generated = read(join(evalDir, 'responses/main', `${variant}.json`));
  const heap = read(join(here, `${task}-end-heap-after-synthesis.json`));
  const shown = {};
  for (const e of heap.edges) {
    let m = /^(\S+)\(Node\) -val-> \S+\((-?\d+)\)$/.exec(e);
    if (m) (shown[mapId(m[1])] ??= [null, null])[0] = Number(m[2]);
    m = /^(\S+)\(Node\) -next-> (\S+)\(Node\)$/.exec(e);
    if (m) (shown[mapId(m[1])] ??= [null, null])[1] = mapId(m[2]);
  }
  const row = {
    variant, seconds,
    kanon_lastSynthesis: read(join(here, `${task}-source-after.json`)).lastSynthesis,
    validation: response.validation,
    same_code_as_kanon_response: same(response, kanon),
    same_code_as_generated_variant: same(response, generated),
    edits_receivers_args_same_as_generated: JSON.stringify(norm(kanonReq)) === JSON.stringify(norm(genReq)),
    pre_states_same_as_generated_as_sets: JSON.stringify(preStates(kanonReq)) === JSON.stringify(preStates(genReq)),
    kanon_edits: norm(kanonReq).map((c) => c.edits),
    end_of_program: { reference: refEnd, kanon_shown: shown, tests_passed: heap.tests_passed, variable_a: heap.edges.find((e) => e.startsWith('var a')),
      match: JSON.stringify(Object.entries(shown).sort()) === JSON.stringify(Object.entries(refEnd).sort()) },
  };
  if (response.validation?.status === 'passed') {
    for (const [which, suffix] of [['heldout', ''], ['excluded', '-excluded']]) {
      row[which] = classify(JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, env,
        input: JSON.stringify({ reference: join(evalDir, 'refs', `swapAdjacent${suffix}.mjs`), className: 'Node', method: 'swapAdjacent', helpers: response.code, composedMethod: response.composed_method_code }) })));
    }
  }
  results.tasks[task] = row;
  console.log(task, JSON.stringify({ variant, validation: row.validation?.status, same_kanon: row.same_code_as_kanon_response, same_generated: row.same_code_as_generated_variant,
    edits_same: row.edits_receivers_args_same_as_generated, pre_same: row.pre_states_same_as_generated_as_sets,
    heldout: row.heldout && `${row.heldout.match}/${row.heldout.cases}`, excluded: row.excluded && `${row.excluded.match}/${row.excluded.cases}`, end: row.end_of_program.match, kanon_applied: row.kanon_lastSynthesis.applied }));
}
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(results, null, 1));
