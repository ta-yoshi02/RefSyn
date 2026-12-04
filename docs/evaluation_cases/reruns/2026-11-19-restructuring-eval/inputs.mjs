// Evaluation inputs for rotation, swap and move (PLAN.md), generated with fixed seeds before the
// run. `cases(task, 'main')` meets the task's precondition; `cases(task, 'outside')` does not but the
// reference still runs on it. Nothing is removed or added after running.
const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Classes as in each request's validation.classes, with the reference method.
const TREE = (m) => `class TreeNode {\n    constructor() {\n        this.left = null;\n        this.right = null;\n    }\n\n    ${m}\n}`;
export const tasks = {
  rotateRight: { className: 'TreeNode', classSource: TREE('rotateRight() { const l = this.left; this.left = l.right; l.right = this; return l; }'),
    main: (n) => n.left !== null && n.left.right !== null, outside: (n) => n.left !== null && n.left.right === null, seed: 0x52524f54 },
  rotateLeft: { className: 'TreeNode', classSource: TREE('rotateLeft() { const r = this.right; this.right = r.left; r.left = this; return r; }'),
    main: (n) => n.right !== null && n.right.left !== null, outside: (n) => n.right !== null && n.right.left === null, seed: 0x524c4f54 },
  swapChildren: { className: 'TreeNode', classSource: TREE('swapChildren() { const l = this.left; this.left = this.right; this.right = l; }'),
    main: (n) => n.left !== null && n.right !== null, outside: (n) => (n.left === null) !== (n.right === null), seed: 0x53574348 },
  swapFirstTwo: { className: 'Node', classSource: 'class Node {\n    constructor() {\n        this.next = null;\n    }\n\n    swapFirstTwo() { const b = this.next; this.next = b.next; b.next = this; return b; }\n}', seed: 0x53465454 },
  moveToFront: { className: 'Node', classSource: 'class Node {\n  constructor() { this.next = null; this.val = 0; }\n  moveToFront(i) { let p = this; for (let k = 1; k < i; k += 1) p = p.next; const n = p.next; p.next = n.next; n.next = this; return n; }\n}', seed: 0x4d544652 },
};
tasks.rotateRight3 = { ...tasks.rotateRight, seed: 0x52523303 };
tasks.rotateRight4 = { ...tasks.rotateRight, seed: 0x52523404 };
delete tasks.rotateRight;

// ---- trees: 40 random binary trees of 1-40 nodes per task; every node meeting the predicate is a
// receiver, in three shapes (base, shared, aliased).
function treeCases(task, which) {
  const { main, outside, seed } = tasks[task];
  const ok = which === 'main' ? main : outside;
  const rand = rng(seed);
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const out = [];
  const shape = (size) => { if (size === 0) return null; const l = int(0, size - 1); return [shape(l), shape(size - 1 - l)]; };
  for (let t = 0; t < 40; t += 1) {
    const s = shape(int(1, 40));
    const build = (C) => {
      const nodes = [];
      const make = (x) => { if (x === null) return null; const n = new C.TreeNode(); nodes.push(n); n.left = make(x[0]); n.right = make(x[1]); return n; };
      make(s);
      return nodes;
    };
    const probe = build({ TreeNode: class { constructor() { this.left = null; this.right = null; } } });
    const subtree = (n) => { const acc = []; const go = (m) => { if (m === null) return; acc.push(m); go(m.left); go(m.right); }; go(n); return acc; };
    probe.forEach((n, i) => {
      if (!ok(n)) return;
      const sub = subtree(n).map((m) => probe.indexOf(m));
      const pick = () => sub[int(0, sub.length - 1)];
      const sharedAt = pick(), alias1 = pick(), alias2 = pick();
      const position = i === 0 ? 'root' : 'inner';
      for (const variant of ['base', 'shared', 'aliased']) {
        out.push({ name: `tree ${t}, node ${i}, ${position}, ${variant}`, build(C) {
          const nodes = build(C);
          const receiver = nodes[i];
          const roots = { receiver };
          if (i !== 0) roots.root = nodes[0];
          if (variant === 'shared') { const ext = new C.TreeNode(); ext.left = nodes[sharedAt]; roots.ext = ext; }
          if (variant === 'aliased') { roots.a1 = nodes[alias1]; roots.a2 = nodes[alias2]; }
          return { receiver, args: [], roots };
        } });
      }
    });
  }
  return out;
}

// ---- lists: the four shapes of ../2026-11-19-final-eval/inputs.mjs.
const SHAPES = ['alone', 'inner', 'joined', 'aliased'];
function listCase(rand, name, length, shape, args, withVal) {
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const values = Array.from({ length }, () => int(-1000, 1000));
  if (length >= 3) values[int(1, length - 1)] = values[0];
  const prefix = shape === 'inner' ? Array.from({ length: int(1, 4) }, () => int(-1000, 1000)) : [];
  const otherLength = int(1, 3), joinAt = int(0, length - 1), aliasAt = int(0, length - 1);
  return { name, build(C) {
    const node = (v) => { const n = new C.Node(); n.val = v; return n; };
    const nodes = values.map(node);
    nodes.forEach((n, i) => { n.next = nodes[i + 1] ?? null; });
    const receiver = nodes[0];
    const roots = { receiver };
    if (shape === 'inner') { const before = prefix.map(node); before.forEach((n, i) => { n.next = before[i + 1] ?? receiver; }); roots.head = before[0]; }
    if (shape === 'joined') { const other = Array.from({ length: otherLength }, (_, i) => node(7000 + i)); other.forEach((n, i) => { n.next = other[i + 1] ?? nodes[joinAt]; }); roots.other = other[0]; }
    if (shape === 'aliased') { roots.last = nodes[length - 1]; roots.some = nodes[aliasAt]; }
    return { receiver, args, roots };
  } };
}

function swapFirstTwoCases(which) {
  const rand = rng(tasks.swapFirstTwo.seed + (which === 'main' ? 0 : 1));
  const lengths = which === 'main' ? [3, 4, 5, 6, 7, 9, 10, 12, 15, 20, 30, 40] : [2];
  const out = [];
  for (const length of lengths) for (const shape of SHAPES) for (let d = 0; d < 2; d += 1) out.push(listCase(rand, `${shape}, length ${length}, draw ${d}`, length, shape, []));
  return out;
}

function moveToFrontCases(which) {
  const rand = rng(tasks.moveToFront.seed + (which === 'main' ? 0 : 1));
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const out = [];
  for (const length of [4, 5, 6, 7, 9, 10, 12, 15, 20, 30, 40]) {
    let is;
    if (which === 'main') {
      const all = Array.from({ length: length - 3 }, (_, k) => k + 2); // 2 .. length-2
      is = [];
      while (is.length < Math.min(5, all.length)) { const i = all[int(0, all.length - 1)]; if (!is.includes(i)) is.push(i); }
      is.sort((a, b) => a - b);
    } else {
      is = [1, length - 1];
    }
    for (const shape of SHAPES) for (const i of is) out.push(listCase(rand, `${shape}, length ${length}, i ${i}`, length, shape, [i]));
  }
  return out;
}

export function cases(task, which) {
  if (task === 'swapFirstTwo') return swapFirstTwoCases(which);
  if (task === 'moveToFront') return moveToFrontCases(which);
  return treeCases(task, which);
}
