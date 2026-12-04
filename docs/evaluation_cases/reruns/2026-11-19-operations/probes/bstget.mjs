// Acceptance probe for bstGet_h0 (no search): the intended term in the real hole signature, its
// size (every component, variable and `if` counts 1, as AscendRec's levels do), whether each
// measure admits it on the demonstrations, and the translated helper on the held-out trees.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, v, c, iff, load } from './admit-lib.mjs';
import { programs } from '../programs.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const task = load('bstGet', 0);
const H = [v('nodeHeap'), v('leftHeap'), v('rightHeap'), v('valHeap')];
const val = c('loadInt', v('valHeap'), c('valOf', v('thisRef'), v('nodeHeap'), v('valHeap')));
const child = (f) => c(`${f}Of`, v('thisRef'), v('nodeHeap'), v('nodeHeap'));
const rec = (f) => c('bstGet_h0', child(f), ...H, v('k'));
const body = iff(c('equal', v('k'), val), v('thisRef'), iff(c('leInt', v('k'), val), rec('left'), rec('right')));
const size = (t) => t.kind === 'var' ? 1 : t.kind === 'if' ? 1 + size(t.condition) + size(t.thenBranch) + size(t.elseBranch) : 1 + t.args.reduce((s, a) => s + size(a), 0);
class BNode { constructor() { this.left = null; this.right = null; this.val = 0; } }
const program = programs.find((p) => p.name === 'bstGet');
const jsInputs = program.heldOut.map((hc) => ({ name: hc.name, run(method) { const { receiver, args } = hc.build({ BNode }); const want = (() => { let n = receiver; while (n.val !== args[0]) n = args[0] < n.val ? n.left : n.right; return n; })(); return receiver[method](...args) === want; } }));
const rows = check({ task, label: 'if k == val then this else if k <= val then rec(left) else rec(right)', body, jsInputs, Cls: BNode });
const out = { size: size(body), rows };
fs.writeFileSync(join(here, 'bstget-result.json'), JSON.stringify(out, null, 1));
console.log('size', out.size); for (const r of rows) console.log(JSON.stringify({ ...r, js: r.js?.slice(0, 120) }));
