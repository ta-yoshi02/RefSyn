// Condition D of PLAN.md: requests with the designed demonstrations, built with the same classes and
// the same edit-list rules as ../2026-11-19-beyond-paper-five/gen.mjs (generated, not Kanon recordings).
// Usage: node gen.mjs
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { programs, classSource, structureOf } from '../2026-11-19-beyond-paper-five/programs.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const visGraph = JSON.parse(fs.readFileSync(join(root, 'tests/recordings/popBack/request.json'), 'utf8')).vis_graph;
const isObject = (v) => v !== null && typeof v === 'object';

// Positive, distinct values, used in order across a task's demonstrations.
const VALUES = [105, 213, 371, 419, 540, 633, 708, 860, 927, 1027, 1144, 1207, 1391, 1412, 1525, 1638, 1766, 1831, 1902, 2057, 2113, 2251];
const L = [null, null];
// addLeftmost demonstrations (left depth 0, 1, 2, 4); addRightmost mirrors them.
const leftShapes = [
  [null, [null, L]],          // depth 0: right child, which has a right child
  [L, null],                  // depth 1: no right branch
  [[L, null], L],             // depth 2: a right leaf on the receiver
  [[[[L, null], L], null], null], // depth 4: a right leaf only on the second node of the left chain
];
const mirror = (s) => (s === null ? null : [mirror(s[1]), mirror(s[0])]);
export const designed = {
  dllPushBack: { lengths: [1, 2, 4, 7], args: (n) => [300 + n] },
  addLeftmost: { shapes: leftShapes, args: (n) => [500 + n] },
  addRightmost: { shapes: leftShapes.map(mirror), args: (n) => [600 + n] },
};

function build(Cls, task, n, values) {
  const next = () => values.shift();
  if (task === 'dllPushBack') {
    const nodes = Array.from({ length: designed.dllPushBack.lengths[n] }, () => { const m = new Cls(); m.val = next(); return m; });
    nodes.forEach((m, i) => { m.next = nodes[i + 1] ?? null; m.prev = nodes[i - 1] ?? null; });
    return nodes[0];
  }
  const make = (s) => { if (s === null) return null; const m = new Cls(); m.val = next(); m.left = make(s[0]); m.right = make(s[1]); return m; };
  return make(designed[task].shapes[n]);
}

for (const task of Object.keys(designed)) {
  const program = programs.find((p) => p.name === task);
  const { className, pointers } = structureOf(program);
  const fields = ['val', ...pointers];
  const Cls = new Function(`${classSource(program)}\nreturn ${className};`)();
  const values = [...VALUES];
  const calls = [], cases = [];
  const count = task === 'dllPushBack' ? designed.dllPushBack.lengths.length : designed[task].shapes.length;
  for (let n = 0; n < count; n += 1) {
    const label = `demo${n + 1}`;
    const args = designed[task].args(n);
    const receiver = build(Cls, task, n, values);
    const ids = new Map();
    const visit = (o) => { if (!isObject(o) || ids.has(o)) return; ids.set(o, `${label}-o${ids.size + 1}`); for (const f of pointers) visit(o[f]); };
    visit(receiver);
    const before = new Map([...ids.keys()].map((o) => [o, Object.fromEntries(fields.map((f) => [f, o[f]]))]));
    const objects = [...ids].map(([o, id]) => ({ id, className, fields: Object.fromEntries(fields.map((f) => [f, isObject(o[f]) ? { ref: ids.get(o[f]) } : o[f] ?? null])) }));
    const vals = Object.fromEntries([...ids].flatMap(([o, id]) => fields.map((f) => [`${id}-${f}`, isObject(o[f]) ? undefined : o[f] ?? null]).filter(([, v]) => v !== undefined)));
    const returned = receiver[task](...args);
    const created = new Map();
    const discover = (o) => { if (!isObject(o) || ids.has(o) || created.has(o)) return; created.set(o, `__${label}t${created.size + 1}`); for (const f of pointers) discover(o[f]); };
    for (const o of ids.keys()) for (const f of pointers) discover(o[f]);
    discover(returned);
    const idOf = (o) => ids.get(o) ?? created.get(o);
    let literals = 0;
    const literal = (v) => { const id = `__${label}l${++literals}`; return [id, { editType: 'addNode', id, label: String(v), isLiteral: true, type: 'number' }]; };
    const ops = [];
    for (const [, id] of created) ops.push({ editType: 'addNode', id, label: className, isLiteral: false });
    for (const [o, id] of created) {
      for (const f of fields) {
        const v = o[f];
        if (isObject(v)) ops.push({ editType: 'addEdge', from: id, to: idOf(v), label: f });
        else if (typeof v === 'number') { const [lit, op] = literal(v); ops.push(op, { editType: 'addEdge', from: id, to: lit, label: f }); }
      }
    }
    for (const [o, id] of ids) {
      for (const f of fields) {
        const old = before.get(o)[f], now = o[f];
        if (old === now) continue;
        if (!isObject(now) && typeof now === 'number') { const [lit, op] = literal(now); ops.push(op, { editType: 'editEdgeReference', from: id, oldTo: `${id}-${f}`, newTo: lit, label: f }); }
        else if (old === null || old === undefined) ops.push({ editType: 'addEdge', from: id, to: idOf(now), label: f });
        else if (now === null) ops.push({ editType: 'deleteEdge', from: id, to: idOf(old), label: f });
        else ops.push({ editType: 'editEdgeReference', from: id, oldTo: idOf(old), newTo: idOf(now), label: f });
      }
    }
    if (isObject(returned)) ops.push({ editType: 'addVariable', to: idOf(returned), label: 'return' });
    calls.push({ callLabel: label, contextSensitiveID: 'generated', receiverObject: ids.get(receiver), methodName: task, operations: ops,
      arguments: args, argumentTypes: args.map(() => 'Int'), argumentNames: args.map((_, i) => `arg${i}`), methodParamNames: program.params,
      receiverClassName: className, precondGraph: { nodes: [], edges: [] }, actualGraph: { nodes: [], edges: [] }, idMapping: {} });
    cases.push({ callLabel: label, contextSensitiveID: 'generated', objects, values: vals, arguments: args });
  }
  const instance = Object.fromEntries([...pointers.map((f) => [f, null]), ['val', { undefined: true }]]);
  const request = { method_calls: calls, vis_graph: visGraph, validation: { version: 3, classes: [{ name: className, source: classSource(program, false), instance }], cases } };
  fs.mkdirSync(join(here, 'requests'), { recursive: true });
  fs.writeFileSync(join(here, 'requests', `${task}.json`), JSON.stringify(request, null, 1));
  console.log(task, calls.map((c) => `${c.operations.map((o) => o.editType).join('+')}`).join(' | '));
}
