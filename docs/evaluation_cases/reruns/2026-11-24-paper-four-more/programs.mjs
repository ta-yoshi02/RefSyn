// The four singly linked list methods of PREREGISTRATION.md: reference implementations,
// preconditions, the demonstrations of the main result (A) and of the sweep (B), and the held-out
// inputs. Used by gen.mjs (requests), refs/<method>.mjs and refs/<method>-excluded.mjs (inputs for
// scripts/compare_with_reference.mjs) and whole-state/make_tasks.mjs.
//
// popFront and removeAfter are copied unchanged from ../2026-11-19-beyond-paper-five/programs.mjs.

export const CLASS = 'Node';
export const POINTERS = ['next'];

// Node values of the sweep demonstrations, as in ../2026-11-18-recursion-check/paper-five/demo-sweep/run.py.
export const VALUE_SETS = {
  default: [14, -8, 23, 0, 31, -5, 17, 42, 9, -12, 26, 3],
  alt: [101, 213, 307, 419, 523, 631, 743, 857, 911, 1019, 1123, 1237],
};

export const methods = {
  popFront: {
    params: [], argKinds: [],
    body: 'popFront() { const r = this.next; this.next = null; return r; }',
    precondition: 'length >= 2',
    sweep: { item: 'length', pool: [2, 3, 4, 5, 6] },
  },
  removeAfter: {
    params: ['i'], argKinds: ['Int'],
    body: 'removeAfter(i) { let n = this; for (let k = 0; k < i; k += 1) n = n.next; n.next = n.next.next; }',
    precondition: '0 <= i <= length - 3',
    sweep: { item: 'index', pool: [0, 1, 2, 3] },
    // Preregistered boundary diagnostics: i = 4 on a length-6 list (i = length - 2) is outside the
    // precondition of the reused definition (the removed node is the last one, so the write is
    // `next = null`, a deleteEdge).
    diagnostics: [[4], [1, 4], [0, 2, 4]],
  },
  concat: {
    params: ['other'], argKinds: ['Ref'],
    body: 'concat(other) { let n = this; while (n.next !== null) n = n.next; n.next = other; }',
    precondition: 'other !== null, and other\'s list is disjoint from the receiver\'s list',
    sweep: { item: 'length', pool: [1, 2, 3, 4, 5, 6] },
  },
  swapAfter: {
    params: ['i'], argKinds: ['Int'],
    body: 'swapAfter(i) { let a = this; for (let k = 0; k < i; k += 1) a = a.next; const b = a.next; const c = b.next; a.next = c; b.next = c.next; c.next = b; }',
    precondition: '0 <= i <= length - 3 (b = a.next and c = b.next are not null)',
    sweep: { item: 'index', pool: [0, 1, 2, 3] },
  },
};

export const INDEXED_LENGTH = 6;
// Length of the `other` list of each concat sweep demonstration.
export const SWEEP_OTHER_LENGTH = 2;

export const classSource = (name, withBody = true) => withBody
  ? `class Node {\n  constructor() { this.next = null; }\n  ${methods[name].body}\n}`
  : `class Node {\n    constructor() {\n        this.next = null;\n    }\n\n    ${name}(${methods[name].params.join(', ')}) {\n    }\n}`;

const range = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => i);
const makeList = (Cls, vals) => {
  const nodes = vals.map((v) => { const o = new Cls(); o.val = v; return o; });
  nodes.forEach((o, i) => { o.next = nodes[i + 1] ?? null; });
  return nodes;
};

// ---- sweep (B): one demonstration per item, each on its own fresh list ----
// Returns the objects of demonstration n (0-based) with their ids, the receiver and the arguments.
export const sweepDemo = (Cls, valueSet, name, item, n) => {
  const VALS = VALUE_SETS[valueSet];
  const label = `demo${n + 1}`;
  const m = methods[name];
  const length = m.sweep.item === 'index' ? INDEXED_LENGTH : item;
  const nodes = makeList(Cls, range(length).map((i) => VALS[(i + 3 * n) % VALS.length]));
  const ids = new Map(nodes.map((o, i) => [o, `${label}-node${i}`]));
  let args = [];
  if (name === 'concat') {
    const other = makeList(Cls, range(SWEEP_OTHER_LENGTH).map((i) => VALS[(length + i + 3 * n) % VALS.length]));
    other.forEach((o, i) => ids.set(o, `${label}-other${i}`));
    args = [other[0]];
  } else if (m.sweep.item === 'index') {
    args = [item];
  }
  return { label, ids, receiver: nodes[0], args };
};

// ---- main result (A): calls on one list, as a user would demonstrate in Kanon ----
// Values are those of the Kanon recordings in tests/recordings (39, 27, 53, 89, 46, 60, 18, 71).
// Each call's pre-state is the previous call's post-state; objects detached by earlier calls stay in
// the state, as in Kanon. `steps[k](previousReturn)` gives the receiver and arguments of call k+1.
export const mainScenario = (Cls, name) => {
  const ids = new Map();
  const add = (vals) => { const nodes = makeList(Cls, vals); nodes.forEach((o) => ids.set(o, `main-new${ids.size + 1}`)); return nodes; };
  if (name === 'popFront') {
    // list of length 4; each call is made on the node the previous call returned: lengths 4, 3, 2.
    const l = add([39, 27, 53, 89]);
    return { ids, steps: [() => ({ receiver: l[0], args: [] }), (r) => ({ receiver: r, args: [] }), (r) => ({ receiver: r, args: [] })] };
  }
  if (name === 'removeAfter') {
    // list of length 7; removeAfter(1), removeAfter(3), removeAfter(0): lengths 7, 6, 5.
    const l = add([39, 27, 53, 89, 46, 60, 18]);
    return { ids, steps: [1, 3, 0].map((i) => () => ({ receiver: l[0], args: [i] })) };
  }
  if (name === 'swapAfter') {
    // list of length 6; swapAfter(0), swapAfter(2), swapAfter(1).
    const l = add([39, 27, 53, 89, 46, 60]);
    return { ids, steps: [0, 2, 1].map((i) => () => ({ receiver: l[0], args: [i] })) };
  }
  if (name === 'concat') {
    // receiver of length 1 (the base case); concat three separate lists of lengths 3, 2, 1:
    // receiver lengths 1, 4, 6 at the calls.
    const l = add([39]);
    const a = add([27, 53, 89]);
    const b = add([46, 60]);
    const c = add([18]);
    return { ids, steps: [a, b, c].map((o) => () => ({ receiver: l[0], args: [o[0]] })) };
  }
  throw new Error(name);
};

// ---- held-out inputs (the scheme of ../2026-11-18-recursion-check/paper-five/counterexamples/heldout.mjs) ----
const heldValues = (length, k) => Array.from({ length }, (_, i) => [5, -13, 0, 71, 5, -2, 60, 0, 19, -40, 8, 33][(i * 7 + k) % 12]);
export const HELD_LENGTHS = [1, 2, 3, 4, 6, 7, 9, 12];
export const LAYOUTS = ['head', 'interior', 'shared'];
// concat: the shapes of `other` (all disjoint from the receiver's list and non-null).
export const OTHER_SHAPES = ['single', 'three', 'middle'];

const valid = (name, length, args) => {
  if (name === 'popFront') return length >= 2;
  if (name === 'removeAfter' || name === 'swapAfter') return args[0] >= 0 && args[0] <= length - 3;
  if (name === 'concat') return args[0] !== 'null';
  throw new Error(name);
};

// All inputs, each marked valid or not; refs/<m>.mjs keeps the valid ones, refs/<m>-excluded.mjs the others.
export const allHeldOutCases = (name) => {
  const cases = [];
  for (const length of HELD_LENGTHS) {
    for (const layout of LAYOUTS) {
      const argSpecs = name === 'popFront' ? [[]]
        : name === 'concat' ? [...OTHER_SHAPES.map((s) => [s]), ['null']]
        : range(length).map((i) => [i]);
      for (const spec of argSpecs) {
        const k = cases.length;
        cases.push({
          name: `${layout}, length ${length}, args ${JSON.stringify(spec)}`,
          layout, length, args: spec, valid: valid(name, length, spec),
          build({ Node }) {
            const node = (val, next = null) => { const n = new Node(); n.val = val; n.next = next; return n; };
            const head = heldValues(length, k).reduceRight((next, val) => node(val, next), null);
            const middle = Array.from({ length: Math.floor(length / 2) }).reduce((n) => n.next, head);
            const roots = { receiver: head, alias: head, middle };
            if (layout === 'interior') roots.outer = node(7, node(8, head));
            if (layout === 'shared') Object.assign(roots, { branch: node(77, middle), detached: node(-5, node(6)) });
            let args = spec;
            if (name === 'concat') {
              let other = null;
              if (spec[0] === 'single') other = node(501);
              if (spec[0] === 'three') other = node(511, node(512, node(513)));
              if (spec[0] === 'middle') { const before = node(521, node(522, node(523))); roots.otherList = before; other = before.next; }
              args = [other];
            }
            return { receiver: head, args, roots };
          },
        });
      }
    }
  }
  return cases;
};
export const heldOutCases = (name) => allHeldOutCases(name).filter((c) => c.valid);
export const excludedCases = (name) => allHeldOutCases(name).filter((c) => !c.valid);
