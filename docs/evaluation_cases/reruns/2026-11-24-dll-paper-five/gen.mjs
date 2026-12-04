// Builds the sweep requests and refs/<method>.mjs. Each demonstration runs the reference method of
// programs.mjs on a fresh doubly linked list and turns the difference between the states before and
// after into edits of the kinds Kanon records (addNode, addEdge, editEdgeReference, deleteEdge,
// addVariable for `return`), with the rules of ../2026-11-19-beyond-paper-five/gen.mjs.
// These are generated edit lists, not Kanon UI recordings.
//
// Usage: node gen.mjs <valueSet> <method> <item,item,...> [outFile]   (one request)
//        node gen.mjs --refs                                          (refs/<method>.mjs)
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLASS, POINTERS, VALUE_SETS, methods, classSource, demo } from './programs.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const isObject = (v) => v !== null && typeof v === 'object';
const FIELDS = ['val', ...POINTERS];

export function request(valueSet, name, items) {
  const VALS = VALUE_SETS[valueSet];
  const Cls = new Function(`${classSource(name)}\nreturn DNode;`)();
  const visGraph = JSON.parse(fs.readFileSync(join(root, 'tests/recordings/popBack/request.json'), 'utf8')).vis_graph;
  const calls = [], cases = [];
  items.forEach((item, n) => {
    const label = `demo${n + 1}`;
    const { length, args } = demo(name, item, n);
    // Values and ids as in demo-sweep/run.py: node i of demonstration n has VALS[(i + 3n) % 12].
    const nodes = Array.from({ length }, (_, i) => { const o = new Cls(); o.val = VALS[(i + 3 * n) % VALS.length]; return o; });
    nodes.forEach((o, i) => { o.next = nodes[i + 1] ?? null; o.prev = nodes[i - 1] ?? null; });
    const ids = new Map(nodes.map((o, i) => [o, `${label}-node${i}`]));
    const before = new Map(nodes.map((o) => [o, Object.fromEntries(FIELDS.map((f) => [f, o[f]]))]));
    const objects = nodes.map((o) => ({ id: ids.get(o), className: CLASS, fields: Object.fromEntries(FIELDS.map((f) => [f, isObject(o[f]) ? { ref: ids.get(o[f]) } : o[f] ?? null])) }));
    const values = Object.fromEntries(nodes.map((o) => [`${ids.get(o)}-val`, o.val]));

    const returned = nodes[0][name](...args);

    const created = new Map();
    const discover = (o) => { if (!isObject(o) || ids.has(o) || created.has(o)) return; created.set(o, `__${label}t${created.size + 1}`); for (const f of POINTERS) discover(o[f]); };
    for (const o of nodes) for (const f of POINTERS) discover(o[f]);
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
    for (const o of nodes) {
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
    calls.push({ callLabel: label, contextSensitiveID: 'generated', receiverObject: ids.get(nodes[0]), methodName: name, operations: ops,
      arguments: args, argumentTypes: args.map(() => 'Int'), argumentNames: args.map((_, i) => `arg${i}`), methodParamNames: methods[name].params,
      receiverClassName: CLASS, precondGraph: { nodes: [], edges: [] }, actualGraph: { nodes: [], edges: [] }, idMapping: {} });
    cases.push({ callLabel: label, contextSensitiveID: 'generated', objects, values, arguments: args });
  });
  const instance = { next: null, prev: null, val: { undefined: true } };
  return { method_calls: calls, vis_graph: visGraph, validation: { version: 3, classes: [{ name: CLASS, source: classSource(name, false), instance }], cases } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--refs') {
    fs.mkdirSync(join(here, 'refs'), { recursive: true });
    for (const name of Object.keys(methods)) {
      fs.writeFileSync(join(here, 'refs', `${name}.mjs`),
        `import { classSource as source, heldOutCases } from '../programs.mjs';\nexport const classSource = source(${JSON.stringify(name)});\nexport const cases = heldOutCases(${JSON.stringify(name)});\n`);
    }
  } else {
    const [valueSet, name, items, out] = process.argv.slice(2);
    const text = JSON.stringify(request(valueSet, name, items.split(',').map(Number)));
    if (out) fs.writeFileSync(out, text); else process.stdout.write(text);
  }
}
