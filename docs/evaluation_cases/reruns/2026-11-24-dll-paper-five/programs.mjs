// The five doubly linked list methods of PREREGISTRATION.md: reference implementations, the sweep
// pools and the held-out inputs. Used by gen.mjs (requests) and refs/<method>.mjs (inputs for
// scripts/compare_with_reference.mjs). Mirrors the singly linked sweep
// (../2026-11-18-recursion-check/paper-five/demo-sweep/run.py and ../counterexamples/heldout.mjs).

export const CLASS = 'DNode';
export const POINTERS = ['next', 'prev'];

// Node values of the demonstrations, as in demo-sweep/run.py (VALUES=default / VALUES=alt).
export const VALUE_SETS = {
  default: [14, -8, 23, 0, 31, -5, 17, 42, 9, -12, 26, 3],
  alt: [101, 213, 307, 419, 523, 631, 743, 857, 911, 1019, 1123, 1237],
};

// single: the singly linked method it corresponds to (its held-out arguments are reused).
// indexed: the sweep item is an index on a list of length 6; otherwise it is the list length.
export const methods = {
  dllPushBack: {
    single: 'append', params: ['x'], indexed: false, pool: [1, 2, 3, 4, 5, 6],
    body: `dllPushBack(x) {
    let node = this;
    while (node.next !== null) node = node.next;
    const added = new DNode();
    added.val = x;
    added.prev = node;
    node.next = added;
  }`,
  },
  dllPopBack: {
    single: 'popBack', params: [], indexed: false, pool: [2, 3, 4, 5, 6], minLength: 2,
    body: `dllPopBack() {
    let node = this;
    while (node.next.next !== null) node = node.next;
    const last = node.next;
    node.next = null;
    last.prev = null;
  }`,
  },
  dllSetAt: {
    single: 'setAt', params: ['i', 'x'], indexed: true, pool: [0, 1, 2, 3, 4, 5],
    body: `dllSetAt(i, x) {
    let node = this;
    for (let k = 0; k < i; k += 1) node = node.next;
    node.val = x;
  }`,
  },
  dllInsert: {
    // Index 5 (after the last node of the length-6 list) is left out of the pool, as for the singly
    // linked insert: it writes neither the new node's `next` nor a successor's `prev`.
    single: 'insert', params: ['i', 'x'], indexed: true, pool: [0, 1, 2, 3, 4],
    body: `dllInsert(i, x) {
    let node = this;
    for (let k = 0; k < i; k += 1) node = node.next;
    const added = new DNode();
    added.val = x;
    added.prev = node;
    added.next = node.next;
    if (node.next !== null) node.next.prev = added;
    node.next = added;
  }`,
  },
  dllPrepend: {
    single: 'prepend', params: ['x'], indexed: false, pool: [1, 2, 3, 4, 5, 6],
    body: `dllPrepend(x) {
    const added = new DNode();
    added.val = x;
    added.next = this;
    this.prev = added;
    return added;
  }`,
  },
};

export const INDEXED_LENGTH = 6;

export const classSource = (name, withBody = true) => withBody
  ? `class DNode {\n  constructor() { this.next = null; this.prev = null; }\n  ${methods[name].body}\n}`
  : `class DNode {\n    constructor() {\n        this.next = null;\n        this.prev = null;\n    }\n\n    ${name}(${methods[name].params.join(', ')}) {\n    }\n}`;

// The n-th demonstration (0-based) of a sweep item: list length and arguments, as in demo-sweep/run.py.
export const demo = (name, item, n) => {
  const m = methods[name];
  if (m.indexed) return { length: INDEXED_LENGTH, args: [item, 50 + 7 * n] };
  return { length: item, args: m.params.length ? [50 + 7 * n] : [] };
};

// ---- held-out inputs (the scheme of counterexamples/heldout.mjs, with `prev` kept consistent) ----
const heldValues = (length, k) => Array.from({ length }, (_, i) => [5, -13, 0, 71, 5, -2, 60, 0, 19, -40, 8, 33][(i * 7 + k) % 12]);
const argLists = (single, length, k) => ({
  setAt: Array.from({ length }, (_, a) => [a, -100 - k]),
  insert: Array.from({ length }, (_, i) => [i, 200 + k]),
  append: [[k % 5 === 0 ? 0 : 300 + k]],
  prepend: [[k % 5 === 0 ? 0 : 400 + k]],
  popBack: [[]],
})[single];

export const HELD_LENGTHS = [1, 2, 3, 4, 6, 7, 9, 12];
export const LAYOUTS = ['head', 'interior', 'shared'];

export const heldOutCases = (name) => {
  const m = methods[name];
  const cases = [];
  for (const length of HELD_LENGTHS.filter((n) => n >= (m.minLength ?? 1))) {
    for (const layout of LAYOUTS) {
      for (const args of argLists(m.single, length, cases.length)) {
        const k = cases.length;
        cases.push({
          name: `${layout}, length ${length}, args ${JSON.stringify(args)}`,
          layout, length, args,
          build({ DNode }) {
            const node = (val) => { const n = new DNode(); n.val = val; return n; };
            const link = (nodes) => { nodes.forEach((n, i) => { n.next = nodes[i + 1] ?? null; n.prev = nodes[i - 1] ?? null; }); return nodes; };
            const nodes = link(heldValues(length, k).map(node));
            const head = nodes[0];
            const middle = nodes[Math.floor(length / 2)];
            const roots = { receiver: head, alias: head, middle };
            // interior: two nodes before the receiver, linked both ways.
            if (layout === 'interior') { const outer = link([node(7), node(8), ...nodes])[0]; roots.outer = outer; }
            // shared: another node whose `next` (only) points into the middle, and a detached two-node list.
            if (layout === 'shared') {
              const branch = node(77); branch.next = middle;
              Object.assign(roots, { branch, detached: link([node(-5), node(6)])[0] });
            }
            return { receiver: head, args, roots };
          },
        });
      }
    }
  }
  return cases;
};
