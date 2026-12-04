// Methods of the operation experiment (PREREGISTRATION.md) and the acceptance probes: classes,
// reference implementations, demonstrations and held-out inputs. Each input is built by
// `build(classes)` returning { receiver, args, roots }; gen.mjs turns a demonstration into the
// edits Kanon records, compare_with_reference.mjs runs the held-out inputs.

// Distinct positive values: a value names one node, and signs cannot tell inputs apart.
const VALUES = [105, 213, 371, 419, 540, 633, 708, 860, 1903, 1027, 1144, 1207, 1391, 1412, 1525, 1638, 1766, 1831, 1902, 2057];

const range = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => i);

const classes = {
  Node: { pointers: ['next'], ints: ['val'] },
  BNode: { pointers: ['left', 'right'], ints: ['val'] },
  UF: { pointers: ['parent'], ints: ['rank'] },
};

export const classSourceOf = (className, methods = []) => {
  const { pointers, ints } = classes[className];
  const init = [...pointers.map((f) => `this.${f} = null;`), ...ints.map((f) => `this.${f} = 0;`)].join(' ');
  return `class ${className} {\n  constructor() { ${init} }\n${methods.map((m) => `  ${m}\n`).join('')}}`;
};
export const fieldsOf = (className) => classes[className];

// ---- builders ----
// A singly linked list of `length` nodes; values start at VALUES[shift].
const list = (C, length, shift = 0) => {
  const nodes = range(length).map((i) => { const n = new C.Node(); n.val = VALUES[(i + shift) % VALUES.length]; return n; });
  nodes.forEach((n, i) => { n.next = nodes[i + 1] ?? null; });
  return nodes;
};
// A binary search tree from keys inserted in order.
const bst = (C, keys) => {
  let root = null;
  const nodes = new Map();
  for (const k of keys) {
    const n = new C.BNode(); n.val = k; nodes.set(k, n);
    if (root === null) { root = n; continue; }
    let p = root;
    for (;;) {
      const side = k < p.val ? 'left' : 'right';
      if (p[side] === null) { p[side] = n; break; }
      p = p[side];
    }
  }
  return { root, nodes };
};
// Union-Find forest from parent indices (-1 for a root); rank = height of the node's subtree.
const forest = (C, parents) => {
  const nodes = parents.map(() => new C.UF());
  parents.forEach((p, i) => { if (p >= 0) nodes[i].parent = nodes[p]; });
  const height = (i) => Math.max(0, ...parents.map((p, j) => (p === i ? height(j) + 1 : 0)));
  nodes.forEach((n, i) => { n.rank = height(i); });
  return nodes;
};

const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Held-out list layouts: the receiver is the head, or an interior node whose predecessor is kept
// as a root (the method must not touch it).
const listCases = (minLength, maxLength, argsFor, shiftBase = 7) => {
  const cases = [];
  for (let length = minLength; length <= maxLength; length += 1) {
    for (const layout of ['head', 'interior']) {
      for (const a of argsFor(length)) {
        cases.push({ name: `${layout}, length ${length}, ${a.label}`, build(C) {
          const pre = layout === 'interior' ? list(C, 2, shiftBase + length) : [];
          const nodes = list(C, length, length);
          if (pre.length) pre[1].next = nodes[0];
          return { receiver: nodes[0], args: a.args(nodes), roots: { receiver: nodes[0], ...(pre.length ? { before: pre[0] } : {}) } };
        } });
      }
    }
  }
  return cases;
};

export const programs = [
  // moveToFront(i): detach the i-th node and put it before the receiver; return it.
  // Precondition 2 <= i <= length-2 (see PREREGISTRATION.md for the boundaries).
  {
    name: 'moveToFront', className: 'Node', params: [['i', 'Int']],
    method: 'moveToFront(i) { let p = this; for (let k = 1; k < i; k += 1) p = p.next; const n = p.next; p.next = n.next; n.next = this; return n; }',
    demos: [[4, 2], [6, 3], [9, 5]].map(([length, i], d) => ({ label: `length ${length}, i ${i}`, build(C) {
      const nodes = list(C, length, 4 * d); return { receiver: nodes[0], args: [i], roots: { receiver: nodes[0] } };
    } })),
    heldOut: listCases(4, 10, (length) => range(length - 3).map((k) => ({ label: `i ${k + 2}`, args: () => [k + 2] }))),
  },
  // remove(node): node is given; find its predecessor, bypass node and detach it.
  // Precondition: node is neither the first nor the last node.
  {
    name: 'remove', className: 'Node', params: [['node', 'Ref']],
    method: 'remove(node) { let p = this; while (p.next !== node) p = p.next; p.next = node.next; node.next = null; }',
    demos: [[3, 1], [5, 2], [8, 5]].map(([length, k], d) => ({ label: `length ${length}, node ${k}`, build(C) {
      const nodes = list(C, length, 4 * d); return { receiver: nodes[0], args: [nodes[k]], roots: { receiver: nodes[0] } };
    } })),
    heldOut: listCases(3, 10, (length) => range(length - 2).map((k) => ({ label: `node ${k + 1}`, args: (nodes) => [nodes[k + 1]] }))),
  },
  // unlinkAfter(prev): the control for remove: the predecessor is given, nothing is searched.
  // Precondition: prev.next and prev.next.next are nodes.
  {
    name: 'unlinkAfter', className: 'Node', params: [['prev', 'Ref']],
    method: 'unlinkAfter(prev) { const node = prev.next; prev.next = node.next; node.next = null; }',
    demos: [[3, 1], [5, 2], [8, 5]].map(([length, k], d) => ({ label: `length ${length}, prev ${k - 1}`, build(C) {
      const nodes = list(C, length, 4 * d); return { receiver: nodes[0], args: [nodes[k - 1]], roots: { receiver: nodes[0] } };
    } })),
    heldOut: listCases(3, 10, (length) => range(length - 2).map((k) => ({ label: `prev ${k}`, args: (nodes) => [nodes[k]] }))),
  },
  // bstGet(k): the node with key k in a binary search tree; k is present.
  {
    name: 'bstGet', className: 'BNode', params: [['k', 'Int']],
    method: 'bstGet(k) { let n = this; while (n.val !== k) n = k < n.val ? n.left : n.right; return n; }',
    // Root hit on one node; a left-left path; a right-left path; a mixed path of depth 3.
    demos: [
      [[540], 540], [[540, 371, 708, 213, 419], 213], [[633, 419, 1144, 860, 1525, 708], 860], [[1027, 419, 1525, 213, 860, 708, 1903, 633], 633],
    ].map(([keys, k]) => ({ label: `keys ${keys.join(' ')}, k ${k}`, build(C) {
      const { root } = bst(C, keys); return { receiver: root, args: [k], roots: { receiver: root } };
    } })),
    heldOut: (() => {
      const rand = rng(20261119), cases = [];
      for (let t = 0; t < 30; t += 1) {
        const size = 1 + Math.floor(rand() * 10);
        const pool = [...VALUES]; const keys = [];
        for (let i = 0; i < size; i += 1) keys.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
        for (const k of keys) cases.push({ name: `tree ${t} (${keys.join(' ')}), k ${k}`, build(C) {
          const { root } = bst(C, keys); return { receiver: root, args: [k], roots: { receiver: root } };
        } });
      }
      return cases;
    })(),
  },
];

// ---- acceptance probes (not the experiment): hole signatures for hand-built terms ----
export const probes = [
  // unionRoots(other): root(this).parent = root(other). Roots are found along `parent`.
  {
    name: 'unionRoots', className: 'UF', params: [['other', 'Ref']],
    method: 'unionRoots(other) { let a = this; while (a.parent !== null) a = a.parent; let b = other; while (b.parent !== null) b = b.parent; a.parent = b; }',
    // Two trees; this and other at depths (0,0), (1,2), (2,1), (2,0).
    demos: [[0, 0], [1, 2], [2, 1], [2, 0]].map(([dt, dother]) => ({ label: `depth this ${dt}, other ${dother}`, build(C) {
      // chain a0 <- a1 <- a2 and chain b0 <- b1 <- b2 (index 0 is the root).
      const nodes = forest(C, [-1, 0, 1, -1, 3, 4]);
      return { receiver: nodes[dt], args: [nodes[3 + dother]], roots: { a: nodes[2], b: nodes[5] } };
    } })),
  },
  // cSetBefore(target, v) on a circular list: set the value of the node whose next is target.
  // The same method on an acyclic list is the control (cSetBeforeAcyclic).
  ...[true, false].map((circular) => ({
    name: circular ? 'cSetBefore' : 'cSetBeforeAcyclic', className: 'Node', params: [['target', 'Ref'], ['v', 'Int']],
    method: `${circular ? 'cSetBefore' : 'cSetBeforeAcyclic'}(target, v) { let p = this; while (p.next !== target) p = p.next; p.val = v; }`,
    demos: [[3, 1], [5, 3], [7, circular ? 0 : 6]].map(([length, k], d) => ({ label: `length ${length}, target ${k}`, build(C) {
      const nodes = list(C, length, 4 * d);
      if (circular) nodes[length - 1].next = nodes[0];
      return { receiver: nodes[0], args: [nodes[k], 2000 + d], roots: { receiver: nodes[0] } };
    } })),
  })),
];
