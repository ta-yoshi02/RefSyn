// Boundary inputs left out of each generated method's precondition. For each, a request with the
// first demonstration and the boundary input is written to boundary/requests/, and the edits of the
// boundary input are printed, so that what changes in the operation graph can be read off.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { programs } from './programs.mjs';
import { requestFor } from './gen.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const list = (C, length) => { const ns = Array.from({ length }, (_, i) => { const n = new C.Node(); n.val = 1000 + i; return n; }); ns.forEach((n, i) => { n.next = ns[i + 1] ?? null; }); return ns; };
const at = (length, args) => ({ label: `length ${length}`, build(C) { const ns = list(C, length); return { receiver: ns[0], args: args(ns), roots: { receiver: ns[0] } }; } });
const boundaries = {
  moveToFront: [['i = 1 (the predecessor is the receiver)', at(5, () => [1])], ['i = length-1 (the moved node is the last)', at(5, () => [4])]],
  remove: [['node is the last', at(5, (ns) => [ns[4]])]],
  unlinkAfter: [['prev.next is the last', at(5, (ns) => [ns[3]])]],
};
fs.mkdirSync(join(here, 'boundary/requests'), { recursive: true });
for (const [name, cases] of Object.entries(boundaries)) {
  const program = programs.find((p) => p.name === name);
  cases.forEach(([label, demo], k) => {
    const request = requestFor(program, [program.demos[0], demo]);
    const file = `${name}-${k + 1}`;
    fs.writeFileSync(join(here, 'boundary/requests', `${file}.json`), JSON.stringify(request, null, 1));
    const show = (call) => call.operations.map((o) => `${o.editType} ${o.from ?? ''}.${o.label}${o.to ? ` -> ${o.to}` : ''}${o.newTo ? ` -> ${o.newTo}` : ''}`).join('; ') || '(no edits)';
    console.log(`${file}: ${label}\n  demo1:    ${show(request.method_calls[0])}\n  boundary: ${show(request.method_calls[1])}`);
  });
}
