// swapAdjacent(i) of PREREGISTRATION.md: reference implementation, precondition, the demonstrations
// of the main result (A, with the edit-order / literal-encoding variants) and of the sweep (B), and
// the held-out inputs. Adapted from ../2026-11-24-paper-four-more/programs.mjs (same held-out scheme,
// same value sets, same sweep layout); only the method, its precondition and the variants are new.

export const CLASS = 'Node';
export const POINTERS = ['next'];

export const VALUE_SETS = {
  default: [14, -8, 23, 0, 31, -5, 17, 42, 9, -12, 26, 3],
  alt: [101, 213, 307, 419, 523, 631, 743, 857, 911, 1019, 1123, 1237],
};

export const methods = {
  swapAdjacent: {
    params: ['i'], argKinds: ['Int'],
    body: 'swapAdjacent(i) { let a = this; for (let k = 0; k < i; k += 1) a = a.next; const b = a.next; const t = a.val; a.val = b.val; b.val = t; }',
    precondition: '0 <= i <= length - 2 (b = a.next is not null)',
    sweep: { item: 'index', pool: [0, 1, 2, 3, 4] },
  },
};

export const INDEXED_LENGTH = 6;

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
export const sweepDemo = (Cls, valueSet, name, item, n) => {
  const VALS = VALUE_SETS[valueSet];
  const label = `demo${n + 1}`;
  const nodes = makeList(Cls, range(INDEXED_LENGTH).map((i) => VALS[(i + 3 * n) % VALS.length]));
  const ids = new Map(nodes.map((o, i) => [o, `${label}-node${i}`]));
  return { label, ids, receiver: nodes[0], args: [item] };
};

// ---- main result (A): three calls on one list of length 6, as a user would demonstrate in Kanon ----
export const MAIN_VALUES = [39, 27, 53, 89, 46, 60];
export const MAIN_INDICES = [1, 3, 2];
export const mainScenario = (Cls, name) => {
  if (name !== 'swapAdjacent') throw new Error(name);
  const ids = new Map();
  const l = makeList(Cls, MAIN_VALUES);
  l.forEach((o) => ids.set(o, `main-new${ids.size + 1}`));
  return { ids, steps: MAIN_INDICES.map((i) => () => ({ receiver: l[0], args: [i] })) };
};

// Main variants (preregistered): edit order per call ('ab' = a.val first, 'ba' = b.val first), and
// literal encoding ('new' = new literal node + editEdgeReference, as Kanon records "Add Node" of a
// number; 'reuse' = editEdgeReference to the other node's existing literal, as the 2026-09-09 payload).
const ORDER_COMBOS = ['ab', 'ba'].flatMap((x) => ['ab', 'ba'].flatMap((y) => ['ab', 'ba'].map((z) => [x, y, z])));
export const MAIN_VARIANTS = ['new', 'reuse'].flatMap((literal) => ORDER_COMBOS.map((orders) => ({
  id: `${literal}-${orders.join('-')}`, literal, orders,
})));
export const PRIMARY_VARIANT = 'new-ab-ab-ab';

// ---- held-out inputs (the scheme of ../2026-11-24-paper-four-more/programs.mjs) ----
const heldValues = (length, k) => Array.from({ length }, (_, i) => [5, -13, 0, 71, 5, -2, 60, 0, 19, -40, 8, 33][(i * 7 + k) % 12]);
export const HELD_LENGTHS = [1, 2, 3, 4, 6, 7, 9, 12];
export const LAYOUTS = ['head', 'interior', 'shared'];

const valid = (name, length, args) => {
  if (name === 'swapAdjacent') return args[0] >= 0 && args[0] <= length - 2;
  throw new Error(name);
};

export const allHeldOutCases = (name) => {
  const cases = [];
  for (const length of HELD_LENGTHS) {
    for (const layout of LAYOUTS) {
      for (const spec of range(length).map((i) => [i])) {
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
            return { receiver: head, args: spec, roots };
          },
        });
      }
    }
  }
  return cases;
};
export const heldOutCases = (name) => allHeldOutCases(name).filter((c) => c.valid);
export const excludedCases = (name) => allHeldOutCases(name).filter((c) => !c.valid);
