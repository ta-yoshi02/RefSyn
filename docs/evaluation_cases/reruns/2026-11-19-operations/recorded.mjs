// The Kanon recordings made before this experiment (requests unchanged), their reference methods
// and held-out inputs within each recording's demonstrated condition. `node recorded.mjs` writes
// refs/<name>.mjs for compare_with_reference.mjs.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));

const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Random binary trees (fixed seed); each node that meets `ok` is a receiver, the root kept as a root.
const treeCases = (ok, seed) => {
  const rand = rng(seed), cases = [];
  const shape = (size) => { if (size === 0) return null; const l = Math.floor(rand() * size); return [shape(l), shape(size - 1 - l)]; };
  for (let t = 0; t < 40; t += 1) {
    const s = shape(1 + Math.floor(rand() * 10));
    const build = (C) => { let k = 0; const nodes = []; const make = (x) => { if (x === null) return null; const n = new C.TreeNode(); n.val = 10 * ++k; nodes.push(n); n.left = make(x[0]); n.right = make(x[1]); return n; }; const root = make(s); return { root, nodes }; };
    const probe = build({ TreeNode: class { constructor() { this.left = null; this.right = null; } } });
    probe.nodes.forEach((n, i) => {
      if (!ok(n)) return;
      cases.push({ name: `tree ${t}, node ${i}`, build(C) { const { root, nodes } = build(C); return { receiver: nodes[i], args: [], roots: { root } }; } });
    });
  }
  return cases;
};

// Doubly linked lists of length 2..8; each receiver that meets `ok(i, length)`.
const dllCases = (ok, args = () => []) => {
  const cases = [];
  for (let length = 2; length <= 8; length += 1) for (let i = 0; i < length; i += 1) {
    if (!ok(i, length)) continue;
    cases.push({ name: `length ${length}, node ${i}`, build(C) {
      const ns = Array.from({ length }, (_, k) => { const n = new C.Node(); n.val = 10 * (k + 1); return n; });
      ns.forEach((n, k) => { n.next = ns[k + 1] ?? null; n.prev = ns[k - 1] ?? null; });
      return { receiver: ns[i], args: args(i, length), roots: { head: ns[0] } };
    } });
  }
  return cases;
};

const dir = '..';
export const recorded = [
  { name: 'rotateRight3', request: `${dir}/2026-10-15-rotate-right-494d6d4/rotateRight/raw_request.json`, className: 'TreeNode', method: 'rotateRight',
    condition: 'this.left and this.left.right are non-null',
    classSource: 'class TreeNode {\n  constructor() { this.left = null; this.right = null; }\n  rotateRight() { const l = this.left; this.left = l.right; l.right = this; return l; }\n}',
    cases: () => treeCases((n) => n.left !== null && n.left.right !== null, 101) },
  { name: 'rotateRight4', request: `${dir}/2026-10-15-rotate-right-4demos-494d6d4/rotateRight/raw_request.json`, className: 'TreeNode', method: 'rotateRight',
    condition: 'this.left and this.left.right are non-null',
    classSource: 'class TreeNode {\n  constructor() { this.left = null; this.right = null; }\n  rotateRight() { const l = this.left; this.left = l.right; l.right = this; return l; }\n}',
    cases: () => treeCases((n) => n.left !== null && n.left.right !== null, 101) },
  { name: 'rotateLeft', request: `${dir}/2026-10-30-new-cases/rotateLeft/raw_request.json`, className: 'TreeNode', method: 'rotateLeft',
    condition: 'this.right and this.right.left are non-null',
    classSource: 'class TreeNode {\n  constructor() { this.left = null; this.right = null; }\n  rotateLeft() { const r = this.right; this.right = r.left; r.left = this; return r; }\n}',
    cases: () => treeCases((n) => n.right !== null && n.right.left !== null, 102) },
  { name: 'swapChildren', request: `${dir}/2026-10-30-new-cases/swapChildren/raw_request.json`, className: 'TreeNode', method: 'swapChildren',
    condition: 'this.left and this.right are non-null',
    classSource: 'class TreeNode {\n  constructor() { this.left = null; this.right = null; }\n  swapChildren() { const l = this.left; this.left = this.right; this.right = l; }\n}',
    cases: () => treeCases((n) => n.left !== null && n.right !== null, 103) },
  { name: 'insertAfter', request: `${dir}/2026-10-30-new-cases/insertAfter/raw_request.json`, className: 'Node', method: 'insertAfter',
    condition: 'this.next is non-null',
    classSource: 'class Node {\n  constructor() { this.prev = null; this.next = null; }\n  insertAfter(x) { const n = new Node(); n.val = x; n.prev = this; n.next = this.next; this.next.prev = n; this.next = n; }\n}',
    cases: () => dllCases((i, length) => i < length - 1, (i, length) => [100 + 7 * i + length]) },
  { name: 'unlink', request: `${dir}/2026-10-30-dll-unlink/unlink/raw_request.json`, className: 'Node', method: 'unlink',
    condition: 'this.prev and this.next are non-null',
    classSource: 'class Node {\n  constructor() { this.prev = null; this.next = null; }\n  unlink() { this.prev.next = this.next; this.next.prev = this.prev; }\n}',
    cases: () => dllCases((i, length) => i > 0 && i < length - 1) },
  { name: 'union', request: `${dir}/2026-10-30-uf-union/union/raw_request.json`, className: 'UF', method: 'union',
    condition: 'this and other are roots of different ranks',
    classSource: 'class UF {\n  constructor() { this.parent = null; this.rank = 0; }\n  union(other) { if (this.rank < other.rank) this.parent = other; else other.parent = this; }\n}',
    cases: () => {
      const cases = [];
      for (const withChildren of [false, true]) for (let r1 = 0; r1 <= 3; r1 += 1) for (let r2 = 0; r2 <= 3; r2 += 1) {
        if (r1 === r2) continue;
        cases.push({ name: `ranks ${r1} ${r2}${withChildren ? ', chains under the roots' : ''}`, build(C) {
          const root = (r) => { const n = new C.UF(); n.rank = r; if (withChildren) { let p = n; for (let k = r; k > 0; k -= 1) { const m = new C.UF(); m.rank = k - 1; m.parent = p; p = m; } return [n, p]; } return [n, n]; };
          const [a, la] = root(r1), [b, lb] = root(r2);
          return { receiver: a, args: [b], roots: { la, lb } };
        } });
      }
      return cases;
    } },
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(join(here, 'refs'), { recursive: true });
  for (const r of recorded) {
    fs.writeFileSync(join(here, 'refs', `${r.name}.mjs`),
      `import { recorded } from '../recorded.mjs';\nconst r = recorded.find((x) => x.name === ${JSON.stringify(r.name)});\nexport const classSource = r.classSource;\nexport const cases = r.cases();\n`);
    console.log(r.name, r.cases().length, 'held-out inputs');
  }
}
