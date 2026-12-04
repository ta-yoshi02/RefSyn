// Evaluation inputs of PLAN.md, generated with fixed seeds before any synthesis was run.
import { programs, classSource as sourceOf } from '../2026-11-19-beyond-paper-five/programs.mjs';

const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const SEEDS = { dllPushBack: 0x44504231, addLeftmost: 0x414c4d31, addRightmost: 0x41524d31 };
export const classNameOf = (task) => (task === 'dllPushBack' ? 'DNode' : 'TNode');
export const classSourceOf = (task) => sourceOf(programs.find((p) => p.name === task));

function listCases(rand) {
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const out = [];
  for (const length of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 20, 30, 40]) {
    for (const shape of ['alone', 'inner', 'aliased']) {
      for (let d = 0; d < 2; d += 1) {
        const values = Array.from({ length }, () => int(-1000, 1000));
        if (length >= 3) values[int(1, length - 1)] = values[0];
        const prefix = shape === 'inner' ? Array.from({ length: int(1, 4) }, () => int(-1000, 1000)) : [];
        const aliasAt = int(0, length - 1);
        const x = int(-1000, 1000);
        out.push({ name: `${shape}, length ${length}, draw ${d}`, build({ DNode }) {
          const node = (v) => { const n = new DNode(); n.val = v; return n; };
          const all = [...prefix.map(node), ...values.map(node)];
          all.forEach((n, i) => { n.next = all[i + 1] ?? null; n.prev = all[i - 1] ?? null; });
          const receiver = all[prefix.length];
          const roots = { receiver };
          if (shape === 'inner') roots.head = all[0];
          if (shape === 'aliased') { roots.last = all[all.length - 1]; roots.some = all[prefix.length + aliasAt]; }
          return { receiver, args: [x], roots };
        } });
      }
    }
  }
  return out;
}

function treeCases(rand) {
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const shape = (size) => { if (size === 0) return null; const l = int(0, size - 1); return [shape(l), shape(size - 1 - l)]; };
  const out = [];
  for (let t = 0; t < 40; t += 1) {
    const size = int(1, 40);
    const s = shape(size);
    const values = Array.from({ length: size }, () => int(-1000, 1000));
    const build = (C) => {
      const nodes = []; let k = 0;
      const make = (x) => { if (x === null) return null; const n = new C.TNode(); n.val = values[k++]; nodes.push(n); n.left = make(x[0]); n.right = make(x[1]); return n; };
      make(s);
      return nodes;
    };
    const probe = build({ TNode: class { constructor() { this.left = null; this.right = null; } } });
    const order = probe.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i -= 1) { const j = int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
    for (const i of order.slice(0, 5)) {
      const sub = []; const go = (m) => { if (m === null) return; sub.push(probe.indexOf(m)); go(m.left); go(m.right); }; go(probe[i]);
      const pick = () => sub[int(0, sub.length - 1)];
      const sharedAt = pick(), a1 = pick(), a2 = pick(), x = int(-1000, 1000);
      const position = i === 0 ? 'root' : 'inner';
      for (const variant of ['base', 'shared', 'aliased']) {
        out.push({ name: `tree ${t}, node ${i}, ${position}, ${variant}`, build(C) {
          const nodes = build(C);
          const receiver = nodes[i];
          const roots = { receiver };
          if (i !== 0) roots.root = nodes[0];
          if (variant === 'shared') { const ext = new C.TNode(); ext.val = 7000; ext.left = nodes[sharedAt]; roots.ext = ext; }
          if (variant === 'aliased') { roots.a1 = nodes[a1]; roots.a2 = nodes[a2]; }
          return { receiver, args: [x], roots };
        } });
      }
    }
  }
  return out;
}

export function cases(task) {
  const rand = rng(SEEDS[task]);
  return task === 'dllPushBack' ? listCases(rand) : treeCases(rand);
}
