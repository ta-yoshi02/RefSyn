// Final-evaluation inputs for append and popBack, written before the evaluation was run
// (PREREGISTRATION.md). Not used during development. Fixed seed; no case is removed after running.
//
// Class: the class of the Kanon program (constructor(v) sets next and val).
// Shapes (acyclic only; cyclic lists are outside both methods' precondition):
//   alone     the receiver heads its list and is the only root
//   inner     the receiver is a node inside a longer list; `head` reaches it from before
//   joined    a second list `other` joins the receiver's list at a random node (shared suffix)
//   aliased   extra roots point at the receiver's last node and at a random node of the list
// `length` counts the nodes from the receiver to the end.

const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const classSource = (method) => `class Node {
    constructor(v) {
        this.next = null;
        this.val = v;
    }
${method}
}`;

export const references = {
  append: `    append(x) {
        let n = this;
        while (n.next !== null) n = n.next;
        n.next = new Node(x);
    }`,
  popBack: `    popBack() {
        let n = this;
        while (n.next.next !== null) n = n.next;
        n.next = null;
    }`,
};

const LENGTHS = [1, 2, 3, 4, 6, 7, 9, 10, 11, 12, 13, 15, 20, 40];
const SHAPES = ['alone', 'inner', 'joined', 'aliased'];
const DRAWS = 2;

export function cases(method) {
  const rand = rng(method === 'append' ? 0x20261119 : 0x19112026);
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const out = [];
  for (const length of LENGTHS.filter((n) => method === 'append' || n >= 2)) {
    for (const shape of SHAPES) {
      for (let draw = 0; draw < DRAWS; draw += 1) {
        const values = Array.from({ length }, () => int(-1000, 1000));
        if (length >= 3) values[int(1, length - 1)] = values[0]; // a repeated value
        const prefix = shape === 'inner' ? Array.from({ length: int(1, 4) }, () => int(-1000, 1000)) : [];
        const otherLength = int(1, 3);
        const joinAt = int(0, length - 1);
        const aliasAt = int(0, length - 1);
        const pick = int(0, 2);
        const x = method === 'append' ? [0, values[int(0, length - 1)], int(-5000, 5000)][pick] : undefined;
        out.push({
          name: `${shape}, length ${length}, draw ${draw}`,
          build({ Node }) {
            const nodes = values.map((v) => new Node(v));
            nodes.forEach((n, i) => { n.next = nodes[i + 1] ?? null; });
            const receiver = nodes[0];
            const roots = { receiver };
            if (shape === 'inner') {
              const before = prefix.map((v) => new Node(v));
              before.forEach((n, i) => { n.next = before[i + 1] ?? receiver; });
              roots.head = before[0];
            }
            if (shape === 'joined') {
              const other = Array.from({ length: otherLength }, (_, i) => new Node(7000 + i));
              other.forEach((n, i) => { n.next = other[i + 1] ?? nodes[joinAt]; });
              roots.other = other[0];
            }
            if (shape === 'aliased') {
              roots.last = nodes[length - 1];
              roots.some = nodes[aliasAt];
            }
            return { receiver, args: method === 'append' ? [x] : [], roots };
          },
        });
      }
    }
  }
  return out;
}
