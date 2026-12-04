// Builds one run_payload request per program (requests/) and per probe (probes/requests/), and
// refs/<name>.mjs for compare_with_reference.mjs. Each demonstration runs the reference method on
// its input and turns the difference between the states before and after into the edits Kanon
// records: addNode (object or literal), addEdge, editEdgeReference, deleteEdge and addVariable for
// `return`. Generated edit lists, not Kanon UI recordings.
// Usage: node gen.mjs [boundary]   (boundary: also writes boundary/<name>-<case>.json, see boundary.mjs)
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { programs, probes, classSourceOf, fieldsOf } from './programs.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const visGraph = JSON.parse(fs.readFileSync(join(root, 'tests/recordings/popBack/request.json'), 'utf8')).vis_graph;
const isObject = (v) => v !== null && typeof v === 'object';

export const requestFor = (program, demos) => {
  const { className } = program;
  const { pointers, ints } = fieldsOf(className);
  const fields = [...ints, ...pointers];
  const source = classSourceOf(className, [program.method]);
  const Classes = new Function(`${source}\nreturn { ${className} };`)();
  const calls = [], cases = [];
  demos.forEach((demo, n) => {
    const label = `demo${n + 1}`;
    const { receiver, args, roots } = demo.build(Classes);
    // Objects before the call, numbered in a fixed traversal order from the receiver, args and roots.
    const ids = new Map();
    const visit = (o) => { if (!isObject(o) || ids.has(o)) return; ids.set(o, `${label}-o${ids.size + 1}`); for (const f of pointers) visit(o[f]); };
    visit(receiver); args.forEach(visit); Object.keys(roots ?? {}).sort().forEach((k) => visit(roots[k]));
    const before = new Map([...ids.keys()].map((o) => [o, Object.fromEntries(fields.map((f) => [f, o[f]]))]));
    const objects = [...ids].map(([o, id]) => ({ id, className, fields: Object.fromEntries(fields.map((f) => [f, isObject(o[f]) ? { ref: ids.get(o[f]) } : o[f] ?? null])) }));
    const values = Object.fromEntries([...ids].flatMap(([o, id]) => fields.filter((f) => !isObject(o[f])).map((f) => [`${id}-${f}`, o[f] ?? null])));

    const returned = receiver[program.name](...args);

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
        else if (typeof v === 'number' && v !== 0) { const [lit, op] = literal(v); ops.push(op, { editType: 'addEdge', from: id, to: lit, label: f }); }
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
    const kinds = program.params.map(([, kind]) => kind);
    calls.push({ callLabel: label, contextSensitiveID: 'generated', receiverObject: ids.get(receiver), methodName: program.name, operations: ops,
      arguments: args.map((a, i) => (kinds[i] === 'Ref' ? ids.get(a) : a)), argumentTypes: kinds.map((k) => (k === 'Ref' ? 'Ptr' : 'Int')),
      argumentNames: args.map((_, i) => `arg${i}`), methodParamNames: program.params.map(([name]) => name),
      receiverClassName: className, precondGraph: { nodes: [], edges: [] }, actualGraph: { nodes: [], edges: [] }, idMapping: {} });
    cases.push({ callLabel: label, contextSensitiveID: 'generated', objects, values, arguments: args.map((a, i) => (kinds[i] === 'Ref' ? { ref: ids.get(a) } : a)) });
  });
  const instance = Object.fromEntries([...pointers.map((f) => [f, null]), ...ints.map((f) => [f, 0])]);
  const emptyMethod = `${program.name}(${program.params.map(([p]) => p).join(', ')}) {\n    }`;
  return { method_calls: calls, vis_graph: visGraph, validation: { version: 3, classes: [{ name: className, source: classSourceOf(className, [emptyMethod]), instance }], cases } };
};

const write = (dir, name, request) => {
  fs.mkdirSync(join(here, dir), { recursive: true });
  fs.writeFileSync(join(here, dir, `${name}.json`), JSON.stringify(request, null, 1));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(join(here, 'refs'), { recursive: true });
  for (const program of programs) {
    const request = requestFor(program, program.demos);
    write('requests', program.name, request);
    fs.writeFileSync(join(here, 'refs', `${program.name}.mjs`),
      `import { programs, classSourceOf } from '../programs.mjs';\nconst program = programs.find((p) => p.name === ${JSON.stringify(program.name)});\nexport const classSource = classSourceOf(program.className, [program.method]);\nexport const cases = program.heldOut;\n`);
    console.log(program.name, request.method_calls.map((c) => c.operations.map((o) => o.editType).join('+')).join(' | '), `held-out ${program.heldOut.length}`);
  }
  for (const probe of probes) {
    const request = requestFor(probe, probe.demos);
    write('probes/requests', probe.name, request);
    console.log('probe', probe.name, request.method_calls.map((c) => c.operations.map((o) => o.editType).join('+')).join(' | '));
  }
}
