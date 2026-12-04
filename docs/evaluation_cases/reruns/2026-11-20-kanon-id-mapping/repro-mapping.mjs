// Runs Kanon's own ID-mapping functions (Kanon/src/js/testize.js at 93e6ba7, loaded unmodified into a vm)
// on saved and minimal graphs. The per-call steps of Testize.synthesize (testize.js:1199-1241) are
// repeated here in the same order, calling Kanon's functions; nothing in Kanon is changed.
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-20-kanon-id-mapping/repro-mapping.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const reruns = join(here, '..');
const clone = (x) => JSON.parse(JSON.stringify(x));
const jQuery = { extend: (deep, target, ...sources) => Object.assign(target, ...sources.map(clone)) };
const context = vm.createContext({ __$__: {}, jQuery, console });
vm.runInContext(fs.readFileSync(join(root, 'Kanon/src/js/testize.js'), 'utf8'), context, { filename: 'testize.js' });
const T = context.__$__.Testize;

// testize.js:1199-1241, for one stored test.
function mapCall({ actual, precond, expected, operations, receiver }, runtimeToTempMap, runtimeAliasMap) {
  const trace = {};
  const runtimeAlias = T.buildRuntimeAliasMapping(clone(actual), clone(precond));
  trace.runtimeAlias = runtimeAlias && Object.fromEntries(Object.entries(runtimeAlias).filter(([k, v]) => k !== v)); // non-identity entries
  if (runtimeAlias && Object.keys(runtimeAlias).length > 0) T.mergeRuntimeAliasMapping(runtimeAliasMap, runtimeAlias);
  const candidates = [['precond', precond], ['expected', expected]].map(([name, g]) => {
    const idMapping = {};
    const matched = T.matchingForIdMapping(clone(actual), clone(g), undefined, idMapping);
    const returned = T.buildTempToActualIdMapping(clone(actual), clone(g));
    const score = returned ? Object.keys(returned).filter((k) => k.slice(0, 6) === '__temp').length : null;
    return { against: name, matched, returned, score };
  });
  trace.candidates = candidates;
  let idMapping = null; let bestScore = -1;
  candidates.forEach((c) => { if (c.returned && c.score > bestScore) { bestScore = c.score; idMapping = c.returned; } });
  trace.chosen = idMapping;
  idMapping = T.sanitizeIdMapping(idMapping);
  trace.sanitized = idMapping;
  if (idMapping && Object.keys(idMapping).length > 0) T.mergeRuntimeIdMapping(runtimeToTempMap, idMapping);
  trace.runtimeToTempMap = clone(runtimeToTempMap);
  trace.receiver = T.normalizeIdWithRuntimeMap(receiver, runtimeToTempMap, runtimeAliasMap);
  trace.operations = T.normalizeOperationsWithRuntimeMap(operations, runtimeToTempMap, runtimeAliasMap);
  return trace;
}
const short = (s) => (typeof s === 'string' ? s.replace(/-FunctionDeclaration1-new1/g, '').replace(/-FunctionExpression(\d+)-new(\d+)/g, '-FE$1-new$2') : s);
const showOps = (ops) => ops.map((o) => [o.editType, o.id, o.from, o.to, o.oldTo, o.newTo, o.label].filter((x) => x !== undefined).map(short).join(' '));
const deep = (x) => JSON.parse(JSON.stringify(x, (k, v) => short(v)));
const renameIds = (value, rename) => JSON.parse(JSON.stringify(value), (k, v) => (typeof v === 'string' ? rename(v) : v));

const out = {};
const report = (name, input, trace, note) => {
  out[name] = { note, input_operations: showOps(input.operations), ...deep({ ...trace, operations: showOps(trace.operations) }) };
  console.log(`\n== ${name}: ${note}`);
  for (const c of trace.candidates) console.log(`  candidate vs ${c.against}: matched=${c.matched} returned=${JSON.stringify(deep(c.returned))} score=${c.score}`);
  console.log(`  chosen=${JSON.stringify(deep(trace.chosen))} sanitized=${JSON.stringify(deep(trace.sanitized))}`);
  console.log(`  runtimeAlias (non-identity)=${JSON.stringify(deep(trace.runtimeAlias))}`);
  console.log(`  runtimeToTempMap=${JSON.stringify(deep(trace.runtimeToTempMap))}`);
  console.log(`  operations in : ${JSON.stringify(showOps(input.operations))}`);
  console.log(`  operations out: ${JSON.stringify(showOps(trace.operations))}`);
};

// E1. insertBeforeLast, saved Kanon request (main demonstrations), demonstration 1. vis_graph is the
// first stored test's testData (testize.js:1161-1163), i.e. the expected graph of this demonstration.
// The operations as edited (before normalization) are those Kanon showed in focusedTestOperations
// (raw-operations-insertBeforeLast-demo1.json, recorded again in the browser, see README).
const ibl = JSON.parse(fs.readFileSync(join(reruns, '2026-11-19-beyond-paper-five/kanon/insertBeforeLast-main-request.json'), 'utf8'));
const iblRaw = JSON.parse(fs.readFileSync(join(here, 'raw-operations-insertBeforeLast-demo1.json'), 'utf8'));
const iblInput = { actual: ibl.method_calls[0].actualGraph, precond: ibl.method_calls[0].precondGraph, expected: ibl.vis_graph, operations: iblRaw, receiver: ibl.method_calls[0].receiverObject };
{
  const trace = mapCall(iblInput, {}, {});
  report('E1_insertBeforeLast_saved', iblInput, trace, 'saved request, demonstration 1');
  out.E1_insertBeforeLast_saved.same_as_sent = JSON.stringify(trace.operations) === JSON.stringify(ibl.method_calls[0].operations)
    && JSON.stringify(trace.chosen) === JSON.stringify(ibl.method_calls[0].idMapping);
  console.log(`  same operations and idMapping as the request Kanon sent: ${out.E1_insertBeforeLast_saved.same_as_sent}`);
}

// E2. insertAfter, saved Kanon request of 2026-11-05 (same Kanon commit), demonstration 1.
const ia = JSON.parse(fs.readFileSync(join(reruns, '2026-11-05-boundary-demos/insertAfter/raw_request.json'), 'utf8'));
const iaInput = { actual: ia.method_calls[0].actualGraph, precond: ia.method_calls[0].precondGraph, expected: ia.vis_graph, operations: ia.method_calls[0].operations, receiver: ia.method_calls[0].receiverObject };
report('E2_insertAfter_saved', iaInput, mapCall(iaInput, {}, {}), 'saved request of 2026-11-05, demonstration 1 (ids main-newK)');

// E3. One change to E2: the existing objects get call-scoped ids, as objects built inside a helper do.
const toCall = (s) => s.replace(/^main-new(\d+)/, 'main-call$1-FunctionDeclaration1-new1');
const e3 = renameIds(iaInput, toCall);
report('E3_insertAfter_callScopedIds', e3, mapCall(e3, {}, {}), 'E2 with main-newK renamed to main-callK-FunctionDeclaration1-new1');

// E4. One change to E1: the existing objects get top-level ids (main-newK), as `new Node()` in main does.
const toNew = (s) => s.replace(/^main-call(\d+)-FunctionDeclaration1-new1/, 'main-new$1');
const e4 = renameIds(iblInput, toNew);
report('E4_insertBeforeLast_topLevelIds', e4, mapCall(e4, {}, {}), 'E1 with main-callK-FunctionDeclaration1-new1 renamed to main-newK');

// E5. Minimal graphs: r -> A -> B (call-scoped ids), one new node N.
const node = (id, label = 'Node') => ({ id, label, color: { background: 'skyblue' } });
const lit = (id, label) => ({ id, label, color: { background: 'white' }, isLiteral: true });
const edge = (from, label, to) => ({ from, label, to });
const A = 'main-call1-FunctionDeclaration1-new1'; const B = 'main-call2-FunctionDeclaration1-new1';
const base = { nodes: [node(A), lit(`${A}-val`, '1'), node(B), lit(`${B}-val`, '2'), { id: '__Variable-r', label: 'r' }],
  edges: [edge(A, 'val', `${A}-val`), edge(A, 'next', B), edge(B, 'val', `${B}-val`), edge('__Variable-r', 'r', A)] };
const withNew = (edges) => ({ nodes: [...base.nodes, node('__temp1'), lit('__temp2', '9')], edges: [...edges, edge('__temp1', 'val', '__temp2')] });
const insertExpected = withNew([...base.edges.filter((e) => !(e.from === A && e.label === 'next')), edge(A, 'next', '__temp1'), edge('__temp1', 'next', B)]);
const appendExpected = withNew([...base.edges, edge(B, 'next', '__temp1')]);
const insertOps = [{ editType: 'addNode', id: '__temp1', label: 'Node', isLiteral: false }, { editType: 'addNode', id: '__temp2', label: '9', isLiteral: true, type: 'number' },
  { editType: 'addEdge', from: '__temp1', to: '__temp2', label: 'val' }, { editType: 'addEdge', from: '__temp1', to: B, label: 'next' },
  { editType: 'editEdgeReference', from: A, oldTo: B, newTo: '__temp1', label: 'next' }];
const appendOps = [...insertOps.slice(0, 3), { editType: 'addEdge', from: B, to: '__temp1', label: 'next' }];
const e5a = { actual: base, precond: base, expected: insertExpected, operations: insertOps, receiver: A };
report('E5a_minimal_insert_emptyMethod', e5a, mapCall(e5a, {}, {}), 'r->A->B, new N between A and B; actual = state after the empty method');
const e5b = { actual: base, precond: base, expected: appendExpected, operations: appendOps, receiver: A };
report('E5b_minimal_append_emptyMethod', e5b, mapCall(e5b, {}, {}), 'r->A->B, new N after B; actual = state after the empty method');
// E5c. Intended use: the method has run (code applied) and created N itself, with a runtime id.
const Nrt = 'main-call3-FunctionExpression4-new4';
const afterCorrect = { nodes: [...base.nodes, node(Nrt), lit(`${Nrt}-val`, '9')],
  edges: [...base.edges.filter((e) => !(e.from === A && e.label === 'next')), edge(A, 'next', Nrt), edge(Nrt, 'next', B), edge(Nrt, 'val', `${Nrt}-val`)] };
const e5c = { actual: afterCorrect, precond: base, expected: insertExpected, operations: insertOps, receiver: A };
report('E5c_minimal_insert_afterCorrectCode', e5c, mapCall(e5c, {}, {}), 'same edit; actual = state after code that inserts N (runtime id)');

fs.writeFileSync(join(here, 'repro-mapping-results.json'), JSON.stringify(out, null, 1));
