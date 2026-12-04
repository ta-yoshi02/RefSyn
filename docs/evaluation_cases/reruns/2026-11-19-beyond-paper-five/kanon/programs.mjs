// Kanon programs with the same demonstrations as the generated insertBeforeLast and dllPopBack requests:
// main (requests/<task>.json, mixed-sign values) and positive (dev/requests-positive/<task>.json).
// Same classes, structures, values and arguments, built without arrays (an argument array would appear in the heap).
// Usage: node kanon/programs.mjs  → kanon/<task>-<version>.js
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
export const versions = { main: 'requests', positive: 'dev/requests-positive' };
for (const task of ['insertBeforeLast', 'dllPopBack']) {
  for (const [version, dir] of Object.entries(versions)) {
    const r = JSON.parse(fs.readFileSync(join(here, '..', dir, `${task}.json`), 'utf8'));
    const dll = task === 'dllPopBack';
    const lines = [...r.validation.classes[0].source.split('\n'), ''];
    lines.push(...(dll
      ? ['function d(v, next) {', '    const n = new DNode();', '    n.val = v;', '    n.next = next;', '    if (next !== null) next.prev = n;', '    return n;', '}', '']
      : ['function c(v, next) {', '    const n = new Node();', '    n.val = v;', '    n.next = next;', '    return n;', '}', '']));
    r.method_calls.forEach((call, k) => {
      const objs = Object.fromEntries(r.validation.cases[k].objects.map((o) => [o.id, o]));
      const expr = (id) => (id === null ? 'null' : `${dll ? 'd' : 'c'}(${objs[id].fields.val}, ${expr(objs[id].fields.next?.ref ?? null)})`);
      lines.push(`let r${k + 1} = ${expr(call.receiverObject)};`, `r${k + 1}.${task}(${call.arguments.join(', ')});`);
    });
    fs.writeFileSync(join(here, `${task}-${version}.js`), lines.join('\n') + '\n');
    console.log(`== ${task}-${version}`); console.log(lines.join('\n'));
  }
}
