// Builds run_payload requests and refs/<method>.mjs. Each demonstration runs the reference method of
// programs.mjs and turns the difference between the states before and after into edits of the kinds
// Kanon records (addNode, addEdge, editEdgeReference, deleteEdge, addVariable for `return`), with the
// rules of ../2026-11-19-beyond-paper-five/gen.mjs and ../2026-11-24-dll-paper-five/gen.mjs.
// These are generated edit lists, not Kanon UI recordings.
// Differences from those: an argument may be a node (concat), encoded as Kanon does (`Ptr` with the
// object id in method_calls, `{ ref }` in the validation case); the main demonstrations are calls on
// one state (each call's pre-state is the previous post-state, detached objects stay), as in Kanon.
// Validation objects are listed in Kanon's order: reachable from the receiver, then the arguments,
// then the other objects.
//
// Usage: node gen.mjs sweep <valueSet> <method> <item,item,...> <outFile>
//        node gen.mjs main <method> <outFile>
//        node gen.mjs --refs
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLASS, POINTERS, methods, classSource, sweepDemo, mainScenario } from './programs.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const isObject = (v) => v !== null && typeof v === 'object';
const FIELDS = ['val', ...POINTERS];
const loadClass = (name) => new Function(`${classSource(name)}\nreturn Node;`)();

// One demonstration: `ids` are all objects of the state (with their ids), mutated in place by the call.
// Returns [call, case, returned].
function demonstration(name, label, ids, receiver, args) {
  const order = [];
  const seen = new Set();
  const visit = (o) => { if (!isObject(o) || seen.has(o)) return; seen.add(o); order.push(o); for (const f of POINTERS) visit(o[f]); };
  visit(receiver); args.forEach(visit); for (const o of ids.keys()) visit(o);
  const before = new Map(order.map((o) => [o, Object.fromEntries(FIELDS.map((f) => [f, o[f]]))]));
  const enc = (v) => (isObject(v) ? { ref: ids.get(v) } : v ?? null);
  const objects = order.map((o) => ({ id: ids.get(o), className: CLASS, fields: Object.fromEntries(FIELDS.map((f) => [f, enc(o[f])])) }));
  const values = Object.fromEntries(order.flatMap((o) => FIELDS.filter((f) => !isObject(o[f])).map((f) => [`${ids.get(o)}-${f}`, o[f] ?? null])));
  const encodedArgs = args.map(enc);

  const returned = receiver[name](...args);

  const created = new Map();
  const discover = (o) => { if (!isObject(o) || ids.has(o) || created.has(o)) return; created.set(o, `__${label}t${created.size + 1}`); for (const f of POINTERS) discover(o[f]); };
  for (const o of order) for (const f of POINTERS) discover(o[f]);
  discover(returned);
  const idOf = (o) => ids.get(o) ?? created.get(o);
  let literals = 0;
  const literal = (v) => { const id = `__${label}l${++literals}`; return [id, { editType: 'addNode', id, label: String(v), isLiteral: true, type: 'number' }]; };
  const ops = [];
  for (const [, id] of created) ops.push({ editType: 'addNode', id, label: CLASS, isLiteral: false });
  for (const [o, id] of created) {
    for (const f of FIELDS) {
      const v = o[f];
      if (isObject(v)) ops.push({ editType: 'addEdge', from: id, to: idOf(v), label: f });
      else if (typeof v === 'number') { const [lit, op] = literal(v); ops.push(op, { editType: 'addEdge', from: id, to: lit, label: f }); }
    }
  }
  for (const o of order) {
    const id = ids.get(o);
    for (const f of FIELDS) {
      const old = before.get(o)[f], now = o[f];
      if (old === now) continue;
      if (!isObject(now) && typeof now === 'number') { const [lit, op] = literal(now); ops.push(op, { editType: 'editEdgeReference', from: id, oldTo: `${id}-${f}`, newTo: lit, label: f }); }
      else if (old === null || old === undefined) ops.push({ editType: 'addEdge', from: id, to: idOf(now), label: f });
      else if (now === null) ops.push({ editType: 'deleteEdge', from: id, to: idOf(old), label: f });
      else ops.push({ editType: 'editEdgeReference', from: id, oldTo: idOf(old), newTo: idOf(now), label: f });
    }
  }
  if (isObject(returned)) ops.push({ editType: 'addVariable', to: idOf(returned), label: 'return' });
  for (const [o, id] of created) ids.set(o, id);
  const call = {
    callLabel: label, contextSensitiveID: 'generated', receiverObject: ids.get(receiver), methodName: name, operations: ops,
    arguments: args.map((a) => (isObject(a) ? ids.get(a) : a)), argumentTypes: args.map((a) => (isObject(a) ? 'Ptr' : 'Int')),
    argumentNames: args.map((_, i) => `arg${i}`), methodParamNames: methods[name].params,
    receiverClassName: CLASS, precondGraph: { nodes: [], edges: [] }, actualGraph: { nodes: [], edges: [] }, idMapping: {},
  };
  return [call, { callLabel: label, contextSensitiveID: 'generated', objects, values, arguments: encodedArgs }, returned];
}

const wrap = (name, calls, cases) => ({
  method_calls: calls,
  vis_graph: JSON.parse(fs.readFileSync(join(root, 'tests/recordings/popBack/request.json'), 'utf8')).vis_graph,
  validation: { version: 3, classes: [{ name: CLASS, source: classSource(name, false), instance: { next: null, val: { undefined: true } } }], cases },
});

export function sweepRequest(valueSet, name, items) {
  const Cls = loadClass(name);
  const calls = [], cases = [];
  items.forEach((item, n) => {
    const { label, ids, receiver, args } = sweepDemo(Cls, valueSet, name, item, n);
    const [call, c] = demonstration(name, label, ids, receiver, args);
    calls.push(call); cases.push(c);
  });
  return wrap(name, calls, cases);
}

export function mainRequest(name) {
  const Cls = loadClass(name);
  const { ids, steps } = mainScenario(Cls, name);
  const calls = [], cases = [];
  let previous;
  steps.forEach((step, n) => {
    const { receiver, args } = step(previous);
    const [call, c, returned] = demonstration(name, `call${n + 1}`, ids, receiver, args);
    calls.push(call); cases.push(c); previous = returned;
  });
  return wrap(name, calls, cases);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === '--refs') {
    fs.mkdirSync(join(here, 'refs'), { recursive: true });
    for (const name of Object.keys(methods)) {
      for (const [suffix, fn] of [['', 'heldOutCases'], ['-excluded', 'excludedCases']]) {
        fs.writeFileSync(join(here, 'refs', `${name}${suffix}.mjs`),
          `import { classSource as source, ${fn} } from '../programs.mjs';\nexport const classSource = source(${JSON.stringify(name)});\nexport const cases = ${fn}(${JSON.stringify(name)});\n`);
      }
    }
  } else if (mode === 'sweep') {
    const [valueSet, name, items, out] = rest;
    fs.writeFileSync(out, JSON.stringify(sweepRequest(valueSet, name, items.split(',').map(Number))));
  } else if (mode === 'main') {
    const [name, out] = rest;
    fs.writeFileSync(out, JSON.stringify(mainRequest(name), null, 1));
  } else {
    throw new Error('usage');
  }
}
