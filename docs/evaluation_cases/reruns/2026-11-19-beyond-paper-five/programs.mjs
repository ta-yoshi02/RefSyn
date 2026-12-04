// The methods of PREREGISTRATION.md: reference implementations, demonstration choices and held-out
// inputs. Used by gen.mjs (requests) and by refs/<name>.mjs (inputs for compare_with_reference.mjs).

const structures = {
  list: { className: 'Node', pointers: ['next'] },
  dlist: { className: 'DNode', pointers: ['next', 'prev'] },
  tree: { className: 'TNode', pointers: ['left', 'right'] },
};

// Distinct values, so that a value names one node.
// VALUES=positive (development probe): distinct positive values, so that signs cannot tell demonstrations apart.
const VALUES = (typeof process !== 'undefined' && process.env.VALUES === 'positive')
  ? [105, 213, 371, 419, 540, 633, 708, 860, 1903, 1027, 1144, 1207, 1391, 1412, 1525, 1638, 1766, 1831, 1902, 2057]
  : [5, -13, 71, 19, -40, 33, 8, 60, -2, 27, 44, -7, 91, 12, -25, 38, 66, -31, 2, 57];

export const programs = [
  // ---- singly linked lists ----
  { name: 'getAt', structure: 'list', params: ['i'],
    body: 'getAt(i) { let n = this; for (let k = 0; k < i; k += 1) n = n.next; return n; }',
    minLength: 1, args: (len) => range(len).map((i) => [i]), demoArgs: (len, which) => [indexFor(which, len - 1)] },
  { name: 'setLast', structure: 'list', params: ['v'],
    body: 'setLast(v) { let n = this; while (n.next !== null) n = n.next; n.val = v; }',
    minLength: 1, args: (len, k) => [[700 + k]], demoArgs: (len, which, n) => [700 + n] },
  { name: 'removeAfter', structure: 'list', params: ['i'],
    body: 'removeAfter(i) { let n = this; for (let k = 0; k < i; k += 1) n = n.next; n.next = n.next.next; }',
    minLength: 3, args: (len) => range(len - 2).map((i) => [i]), demoArgs: (len, which) => [indexFor(which, len - 3)] },
  { name: 'popFront', structure: 'list', params: [],
    body: 'popFront() { const r = this.next; this.next = null; return r; }',
    minLength: 2, args: () => [[]], demoArgs: () => [] },
  { name: 'insertBeforeLast', structure: 'list', params: ['x'],
    body: 'insertBeforeLast(x) { let p = this; while (p.next.next !== null) p = p.next; const n = new Node(); n.val = x; n.next = p.next; p.next = n; }',
    minLength: 2, args: (len, k) => [[800 + k]], demoArgs: (len, which, n) => [800 + n] },
  { name: 'setFirstWith', structure: 'list', params: ['t', 'v'],
    body: 'setFirstWith(t, v) { let n = this; while (n.val !== t) n = n.next; n.val = v; }',
    minLength: 1, args: (len, k) => range(len).map((i) => [VALUES[(i + k) % VALUES.length], 900 + i]),
    demoArgs: (len, which, n) => [VALUES[(indexFor(which, len - 1) + n) % VALUES.length], 900 + n], valueShift: (n) => n },
  { name: 'swapFirstTwo', structure: 'list', params: [],
    body: 'swapFirstTwo() { const b = this.next; this.next = b.next; b.next = this; return b; }',
    minLength: 3, args: () => [[]], demoArgs: () => [] },
  // ---- doubly linked lists ----
  { name: 'dllPushBack', structure: 'dlist', params: ['x'],
    body: 'dllPushBack(x) { let n = this; while (n.next !== null) n = n.next; const m = new DNode(); m.val = x; m.prev = n; n.next = m; }',
    minLength: 1, args: (len, k) => [[300 + k]], demoArgs: (len, which, n) => [300 + n] },
  { name: 'dllInsertAfter', structure: 'dlist', params: ['i', 'x'],
    body: 'dllInsertAfter(i, x) { let a = this; for (let k = 0; k < i; k += 1) a = a.next; const b = a.next; const m = new DNode(); m.val = x; m.prev = a; m.next = b; a.next = m; b.prev = m; }',
    minLength: 2, args: (len, k) => range(len - 1).map((i) => [i, 400 + k]), demoArgs: (len, which, n) => [indexFor(which, len - 2), 400 + n] },
  { name: 'dllPopBack', structure: 'dlist', params: [],
    body: 'dllPopBack() { let n = this; while (n.next !== null) n = n.next; n.prev.next = null; n.prev = null; }',
    minLength: 2, args: () => [[]], demoArgs: () => [] },
  { name: 'dllPopFront', structure: 'dlist', params: [],
    body: 'dllPopFront() { const s = this.next; s.prev = null; this.next = null; return s; }',
    minLength: 2, args: () => [[]], demoArgs: () => [] },
  // ---- binary trees ----
  { name: 'addLeftmost', structure: 'tree', params: ['x'], side: 'left',
    body: 'addLeftmost(x) { let n = this; while (n.left !== null) n = n.left; const m = new TNode(); m.val = x; n.left = m; }',
    args: (size, k) => [[500 + k]], demoArgs: (size, which, n) => [500 + n] },
  { name: 'addRightmost', structure: 'tree', params: ['x'], side: 'right',
    body: 'addRightmost(x) { let n = this; while (n.right !== null) n = n.right; const m = new TNode(); m.val = x; n.right = m; }',
    args: (size, k) => [[600 + k]], demoArgs: (size, which, n) => [600 + n] },
];

function range(n) { return Array.from({ length: Math.max(0, n) }, (_, i) => i); }
// base → 0, mid → 1, max → the largest valid index.
function indexFor(which, max) { return which === 'base' ? 0 : which === 'mid' ? Math.min(1, max) : max; }

export const structureOf = (program) => structures[program.structure];

export const classSource = (program, withBody = true) => {
  const { className, pointers } = structureOf(program);
  const init = pointers.map((f) => `this.${f} = null;`).join(' ');
  const method = withBody ? program.body : `${program.name}(${program.params.join(', ')}) {\n    }`;
  return withBody
    ? `class ${className} {\n  constructor() { ${init} }\n  ${method}\n}`
    : `class ${className} {\n    constructor() {\n        ${pointers.map((f) => `this.${f} = null;`).join('\n        ')}\n    }\n\n    ${method}\n}`;
};

// ---- building inputs ----
export const buildList = (Cls, length, shift = 0, doubly = false) => {
  const nodes = range(length).map((i) => { const n = new Cls(); n.val = VALUES[(i + shift) % VALUES.length]; return n; });
  nodes.forEach((n, i) => { n.next = nodes[i + 1] ?? null; if (doubly) n.prev = nodes[i - 1] ?? null; });
  return nodes;
};

// A tree is given as nested [left, right] pairs (null for no child); values follow preorder.
export const buildTree = (Cls, shape, shift = 0) => {
  let k = 0;
  const make = (s) => {
    if (s === null) return null;
    const n = new Cls(); n.val = VALUES[(k++ + shift) % VALUES.length];
    n.left = make(s[0]); n.right = make(s[1]);
    return n;
  };
  return make(shape);
};

// Demonstration trees: the chosen side has depth 0, 2 and 5, with branches on the other side.
const demoShapes = {
  left: [[null, null], [[[null, null], [null, null]], [null, null]], [[[[[[null, null], null], [null, null]], null], [[null, null], null]], [null, [null, null]]]],
};
demoShapes.right = demoShapes.left.map(function mirror(s) { return s === null ? null : [mirror(s[1]), mirror(s[0])]; });

// The three demonstrations: [size, which] → state, args.
export const demos = (program) => {
  if (program.structure === 'tree') {
    return demoShapes[program.side].map((shape, n) => ({ shape, args: program.demoArgs(null, ['base', 'mid', 'max'][n], n), shift: 4 * n }));
  }
  return [[program.minLength, 'base'], [4, 'mid'], [7, 'max']].map(([len, which], n) => ({
    length: Math.max(len, program.minLength), args: program.demoArgs(Math.max(len, program.minLength), which, n), shift: program.valueShift ? program.valueShift(n) : 4 * n,
  }));
};

// ---- held-out inputs for compare_with_reference.mjs ----
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const randomShape = (rand, size) => {
  if (size === 0) return null;
  const left = Math.floor(rand() * size);
  return [randomShape(rand, left), randomShape(rand, size - 1 - left)];
};

export const heldOutCases = (program) => {
  const { className } = structureOf(program);
  const cases = [];
  if (program.structure === 'tree') {
    const rand = rng(20261119);
    for (let t = 0; t < 30; t += 1) {
      const size = 1 + Math.floor(rand() * 10);
      const shape = randomShape(rand, size);
      for (const args of program.args(size, t)) {
        cases.push({ name: `tree ${t}, size ${size}, args ${JSON.stringify(args)}`, build(classes) {
          const root = buildTree(classes[className], shape, t);
          return { receiver: root, args, roots: { receiver: root } };
        } });
      }
    }
    return cases;
  }
  const doubly = program.structure === 'dlist';
  const layouts = doubly ? ['head', 'interior'] : ['head', 'interior', 'shared'];
  for (let length = program.minLength; length <= 10; length += 1) {
    for (const layout of layouts) {
      // One shift per list: setFirstWith draws its target values with it.
      const shift = cases.length;
      for (const args of program.args(length, shift)) {
        cases.push({ name: `${layout}, length ${length}, args ${JSON.stringify(args)}`, build(classes) {
          const Cls = classes[className];
          const nodes = buildList(Cls, length, program.name === 'setFirstWith' ? shift : 0, doubly);
          const head = nodes[0];
          const roots = { receiver: head, alias: head, middle: nodes[Math.floor(length / 2)] };
          const node = (val, next = null) => { const n = new Cls(); n.val = val; n.next = next; return n; };
          if (layout === 'interior') roots.outer = node(970, node(971, head));
          if (layout === 'shared') Object.assign(roots, { branch: node(977, roots.middle), detached: node(-975, node(976)) });
          return { receiver: head, args, roots };
        } });
      }
    }
  }
  return cases;
};
