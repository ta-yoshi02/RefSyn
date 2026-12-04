// Development (after seeing the first results): bstGet with two more demonstrations, added once,
// with paths that the shape-based conditions of the factor-3 result do not separate:
// right-left-right (depth 3) and left-right-right-left (depth 4).
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { programs } from '../programs.mjs';
import { requestFor } from '../gen.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const program = programs.find((p) => p.name === 'bstGet');
const bst = (C, keys) => { let root = null; for (const k of keys) { const n = new C.BNode(); n.val = k; if (!root) { root = n; continue; } let p = root; for (;;) { const s = k < p.val ? 'left' : 'right'; if (!p[s]) { p[s] = n; break; } p = p[s]; } } return root; };
const extra = [[[708, 419, 1525, 1207, 1902, 1391, 1144], 1391], [[1638, 633, 1831, 213, 1027, 860, 1207, 1144], 1144]]
  .map(([keys, k]) => ({ label: `keys ${keys.join(' ')}, k ${k}`, build(C) { const root = bst(C, keys); return { receiver: root, args: [k], roots: { receiver: root } }; } }));
fs.mkdirSync(join(here, 'requests'), { recursive: true });
fs.writeFileSync(join(here, 'requests/bstGet-6demos.json'), JSON.stringify(requestFor(program, [...program.demos, ...extra]), null, 1));
console.log('written');
