// Builds one run_payload request per program in programs.mjs, and refs/<name>.mjs for
// compare_with_reference.mjs. Each demonstration runs the reference method on its input and turns the
// difference between the states before and after into edits of the kinds Kanon records:
// addNode (object or literal), addEdge, editEdgeReference, deleteEdge and addVariable for `return`.
// These are generated edit lists, not Kanon UI recordings.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { programs, classSource, structureOf, demos, buildList, buildTree } from './programs.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const visGraph = JSON.parse(fs.readFileSync(join(root, 'tests/recordings/popBack/request.json'), 'utf8')).vis_graph;
const requestsDir = process.env.VALUES === 'positive' ? 'dev/requests-positive' : 'requests';
fs.mkdirSync(join(here, requestsDir), { recursive: true });
fs.mkdirSync(join(here, 'refs'), { recursive: true });

const isObject = (v) => v !== null && typeof v === 'object';

for (const program of programs) {
  const { className, pointers } = structureOf(program);
  const fields = ['val', ...pointers];
  const classes = new Function(`${classSource(program)}\nreturn { ${className} };`)();
  const Cls = classes[className];
  const calls = [], cases = [];
  demos(program).forEach((demo, n) => {
    const label = `demo${n + 1}`;
    const receiver = program.structure === 'tree' ? buildTree(Cls, demo.shape, demo.shift) : buildList(Cls, demo.length, demo.shift, program.structure === 'dlist')[0];
    // Objects before the call, numbered in a fixed traversal order.
    const ids = new Map();
    const visit = (o) => { if (!isObject(o) || ids.has(o)) return; ids.set(o, `${label}-o${ids.size + 1}`); for (const f of pointers) visit(o[f]); };
    visit(receiver);
    const before = new Map([...ids.keys()].map((o) => [o, Object.fromEntries(fields.map((f) => [f, o[f]]))]));
    const objects = [...ids].map(([o, id]) => ({ id, className, fields: Object.fromEntries(fields.map((f) => [f, isObject(o[f]) ? { ref: ids.get(o[f]) } : o[f] ?? null])) }));
    const values = Object.fromEntries([...ids].flatMap(([o, id]) => fields.map((f) => [`${id}-${f}`, isObject(o[f]) ? undefined : o[f] ?? null]).filter(([, v]) => v !== undefined)));

    const returned = receiver[program.name](...demo.args);

    // New objects reachable after the call, in discovery order from the old objects and the return value.
    const created = new Map();
    const discover = (o) => { if (!isObject(o) || ids.has(o) || created.has(o)) return; created.set(o, `__${label}t${created.size + 1}`); for (const f of pointers) discover(o[f]); };
    for (const o of ids.keys()) for (const f of pointers) discover(o[f]);
    discover(returned);
    const idOf = (o) => ids.get(o) ?? created.get(o);
    let literals = 0;
    const literal = (v) => { const id = `__${label}l${++literals}`; return [id, { editType: 'addNode', id, label: String(v), isLiteral: true, type: 'number' }]; };
    const ops = [];
    for (const [o, id] of created) ops.push({ editType: 'addNode', id, label: className, isLiteral: false });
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
    calls.push({ callLabel: label, contextSensitiveID: 'generated', receiverObject: ids.get(receiver), methodName: program.name, operations: ops,
      arguments: demo.args, argumentTypes: demo.args.map(() => 'Int'), argumentNames: demo.args.map((_, i) => `arg${i}`), methodParamNames: program.params,
      receiverClassName: className, precondGraph: { nodes: [], edges: [] }, actualGraph: { nodes: [], edges: [] }, idMapping: {} });
    cases.push({ callLabel: label, contextSensitiveID: 'generated', objects, values, arguments: demo.args });
  });
  const instance = Object.fromEntries([...pointers.map((f) => [f, null]), ['val', { undefined: true }]]);
  const request = { method_calls: calls, vis_graph: visGraph, validation: { version: 3, classes: [{ name: className, source: classSource(program, false), instance }], cases } };
  fs.writeFileSync(join(here, requestsDir, `${program.name}.json`), JSON.stringify(request, null, 1));
  fs.writeFileSync(join(here, 'refs', `${program.name}.mjs`),
    `import { programs, classSource as source, heldOutCases } from '../programs.mjs';\nconst program = programs.find((p) => p.name === ${JSON.stringify(program.name)});\nexport const classSource = source(program);\nexport const cases = heldOutCases(program);\n`);
  console.log(program.name, calls.map((c) => `${c.operations.length} ops`).join(', '), 'held-out', 'see refs');
}
