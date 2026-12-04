// Kanon programs with the same demonstrations as condition D (requests/<task>.json): the same
// structures, values and arguments, built without arrays (an argument array would appear in the heap).
// Usage: node kanon/programs.mjs  → kanon/<task>.js
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
for (const task of ['dllPushBack', 'addLeftmost', 'addRightmost']) {
  const r = JSON.parse(fs.readFileSync(join(here, '..', 'requests', `${task}.json`), 'utf8'));
  const tree = task !== 'dllPushBack';
  const lines = tree
    ? ['class TNode {', '    constructor() {', '        this.left = null;', '        this.right = null;', '    }', '', `    ${task}(x) {`, '    }', '}', '',
       'function t(v, left, right) {', '    const n = new TNode();', '    n.val = v;', '    n.left = left;', '    n.right = right;', '    return n;', '}', '']
    : ['class DNode {', '    constructor() {', '        this.next = null;', '        this.prev = null;', '    }', '', `    ${task}(x) {`, '    }', '}', '',
       'function d(v, next) {', '    const n = new DNode();', '    n.val = v;', '    n.next = next;', '    if (next !== null) next.prev = n;', '    return n;', '}', ''];
  r.method_calls.forEach((call, k) => {
    const objs = Object.fromEntries(r.validation.cases[k].objects.map((o) => [o.id, o]));
    const expr = (id) => {
      if (id === null) return 'null';
      const o = objs[id];
      return tree ? `t(${o.fields.val}, ${expr(o.fields.left?.ref ?? null)}, ${expr(o.fields.right?.ref ?? null)})` : `d(${o.fields.val}, ${expr(o.fields.next?.ref ?? null)})`;
    };
    lines.push(`let r${k + 1} = ${expr(call.receiverObject)};`, `r${k + 1}.${task}(${call.arguments[0]});`);
  });
  fs.writeFileSync(join(here, `${task}.js`), lines.join('\n') + '\n');
  console.log(`== ${task}`); console.log(lines.slice(18).join('\n'));
}
