// Textbook DLNode (Doubly Linked List) benchmark suite (10 methods)
// for comparing MOLD and Whole-State Transformation PBE on DLL,
// parallel to SLL (2026-11-30-whole-state-field-readers-strict & 2026-11-24-paper-four-more)
// plus dll_splitAfterAt.

export const CLASS = "DLNode";
export const POINTERS = ["next", "prev"];

export const methods = {
  setAt: {
    params: ["i", "v"],
    argKinds: ["Int", "Int"],
    returnsRef: false,
    body: "setAt(i, v) { let n = this; for (let k = 0; k < i; k += 1) n = n.next; n.val = v; }",
    precondition: "0 <= i < length",
  },
  append: {
    params: ["v"],
    argKinds: ["Int"],
    returnsRef: false,
    body: "append(v) { let n = this; while (n.next !== null) n = n.next; const x = new DLNode(); x.val = v; x.prev = n; n.next = x; }",
    precondition: "length >= 1",
  },
  prepend: {
    params: ["v"],
    argKinds: ["Int"],
    returnsRef: true,
    body: "prepend(v) { const x = new DLNode(); x.val = v; x.next = this; this.prev = x; return x; }",
    precondition: "length >= 1 && this.prev === null",
  },
  insertAfterAt: {
    params: ["i", "v"],
    argKinds: ["Int", "Int"],
    returnsRef: false,
    body: "insertAfterAt(i, v) { let p = this; for (let k = 0; k < i; k += 1) p = p.next; const q = p.next; const x = new DLNode(); x.val = v; x.prev = p; x.next = q; p.next = x; q.prev = x; }",
    precondition: "0 <= i <= length - 2",
  },
  popBack: {
    params: [],
    argKinds: [],
    returnsRef: false,
    body: "popBack() { let p = this; while (p.next.next !== null) p = p.next; const last = p.next; last.prev = null; p.next = null; }",
    precondition: "length >= 2",
  },
  popFront: {
    params: [],
    argKinds: [],
    returnsRef: true,
    body: "popFront() { const r = this.next; r.prev = null; this.next = null; return r; }",
    precondition: "length >= 2",
  },
  removeAt: {
    params: ["i"],
    argKinds: ["Int"],
    returnsRef: false,
    body: "removeAt(i) { let p = this; for (let k = 0; k < i - 1; k += 1) p = p.next; const cur = p.next; const nxt = cur.next; p.next = nxt; nxt.prev = p; }",
    precondition: "1 <= i <= length - 2",
  },
  concat: {
    params: ["other"],
    argKinds: ["Ref"],
    returnsRef: false,
    body: "concat(other) { let p = this; while (p.next !== null) p = p.next; p.next = other; other.prev = p; }",
    precondition: "other !== null && other.prev === null && disjoint(this, other)",
  },
  swapAdjacentAt: {
    params: ["i"],
    argKinds: ["Int"],
    returnsRef: false,
    body: "swapAdjacentAt(i) { let p = this; for (let k = 0; k < i - 1; k += 1) p = p.next; const a = p.next; const b = a.next; const c = b.next; p.next = b; b.prev = p; a.next = c; c.prev = a; b.next = a; a.prev = b; }",
    precondition: "1 <= i <= length - 3",
  },
  splitAfterAt: {
    params: ["i"],
    argKinds: ["Int"],
    returnsRef: true,
    body: "splitAfterAt(i) { let p = this; for (let k = 0; k < i; k += 1) p = p.next; const r = p.next; r.prev = null; p.next = null; return r; }",
    precondition: "0 <= i <= length - 2",
  },
};

export const METHOD_ORDER = [
  "setAt",
  "append",
  "prepend",
  "insertAfterAt",
  "popBack",
  "popFront",
  "removeAt",
  "concat",
  "swapAdjacentAt",
  "splitAfterAt",
];

export const classSource = (name, withBody = true) =>
  withBody
    ? `class DLNode {\n  constructor() { this.val = 0; this.prev = null; this.next = null; }\n  ${methods[name].body}\n}`
    : `class DLNode {\n  constructor() { this.val = 0; this.prev = null; this.next = null; }\n  ${name}(${methods[name].params.join(", ")}) {}\n}`;

export const makeDL = (Cls, vals) => {
  const nodes = vals.map((v) => {
    const o = new Cls();
    o.val = v;
    o.prev = null;
    o.next = null;
    return o;
  });
  for (let i = 0; i < nodes.length; i += 1) {
    if (i > 0) nodes[i].prev = nodes[i - 1];
    if (i + 1 < nodes.length) nodes[i].next = nodes[i + 1];
  }
  return nodes;
};

// Sequential 3-call scenarios in a single heap (matching Kanon / SLL baseline style)
export const mainScenario = (Cls, name) => {
  const ids = new Map();
  let nextId = 1;
  const add = (vals) => {
    const nodes = makeDL(Cls, vals);
    for (const o of nodes) {
      ids.set(o, `n${nextId}`);
      nextId += 1;
    }
    return nodes;
  };
  if (name === "setAt") {
    const l = add([39, 27, 53, 89]);
    return {
      ids,
      steps: [
        () => ({ receiver: l[0], args: [0, 46] }),
        () => ({ receiver: l[0], args: [2, 60] }),
        () => ({ receiver: l[0], args: [3, 18] }),
      ],
    };
  }
  if (name === "append") {
    const l = add([39]);
    return {
      ids,
      steps: [27, 53, 89].map((v) => () => ({ receiver: l[0], args: [v] })),
    };
  }
  if (name === "prepend") {
    const l = add([39, 27]);
    return {
      ids,
      steps: [
        () => ({ receiver: l[0], args: [53] }),
        (r) => ({ receiver: r, args: [89] }),
        (r) => ({ receiver: r, args: [46] }),
      ],
    };
  }
  if (name === "insertAfterAt") {
    const l = add([39, 27, 53]);
    return {
      ids,
      steps: [
        [0, 89],
        [2, 46],
        [1, 71],
      ].map(([i, v]) => () => ({ receiver: l[0], args: [i, v] })),
    };
  }
  if (name === "popBack") {
    const l = add([39, 27, 53, 89]);
    return {
      ids,
      steps: [0, 1, 2].map(() => () => ({ receiver: l[0], args: [] })),
    };
  }
  if (name === "popFront") {
    const l = add([39, 27, 53, 89]);
    return {
      ids,
      steps: [
        () => ({ receiver: l[0], args: [] }),
        (r) => ({ receiver: r, args: [] }),
        (r) => ({ receiver: r, args: [] }),
      ],
    };
  }
  if (name === "removeAt") {
    const l = add([39, 27, 53, 89, 46, 60, 18]);
    return {
      ids,
      steps: [2, 3, 1].map((i) => () => ({ receiver: l[0], args: [i] })),
    };
  }
  if (name === "concat") {
    const l = add([39]);
    const a = add([27, 53, 89]);
    const b = add([46, 60]);
    const c = add([18]);
    return {
      ids,
      steps: [a, b, c].map((o) => () => ({ receiver: l[0], args: [o[0]] })),
    };
  }
  if (name === "swapAdjacentAt") {
    const l = add([39, 27, 53, 89, 46, 60, 18]);
    return {
      ids,
      steps: [1, 3, 2].map((i) => () => ({ receiver: l[0], args: [i] })),
    };
  }
  if (name === "splitAfterAt") {
    const l = add([39, 27, 53, 89, 46, 60, 18]);
    return {
      ids,
      steps: [
        () => ({ receiver: l[0], args: [2] }),
        (r) => ({ receiver: r, args: [1] }),
        () => ({ receiver: l[0], args: [0] }),
      ],
    };
  }
  throw new Error(`Unknown method ${name}`);
};

// Held-out inputs parallel to SLL (head / interior / shared layouts)
const heldValues = (length, k) =>
  Array.from({ length }, (_, i) => [5, -13, 0, 71, 5, -2, 60, 0, 19, -40, 8, 33][(i * 7 + k) % 12]);
export const HELD_LENGTHS = [1, 2, 3, 4, 6, 7, 9, 12];
export const LAYOUTS = ["head", "interior", "shared"];
export const OTHER_SHAPES = ["single", "three", "detached"];

const range = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => i);

const argLists = (name, length, k) => {
  if (name === "setAt") return range(length).map((i) => [i, -100 - k - i]);
  if (name === "append") return [[k % 5 === 0 ? 0 : 300 + k]];
  if (name === "prepend") return [[k % 5 === 0 ? 0 : 400 + k]];
  if (name === "insertAfterAt") return range(Math.max(0, length - 1)).map((i) => [i, 200 + k + i]);
  if (name === "popBack") return length >= 2 ? [[]] : [];
  if (name === "popFront") return length >= 2 ? [[]] : [];
  if (name === "removeAt") return length >= 3 ? range(length - 2).map((d) => [d + 1]) : [];
  if (name === "concat") return OTHER_SHAPES.map((s) => [s]);
  if (name === "swapAdjacentAt") return length >= 4 ? range(length - 3).map((d) => [d + 1]) : [];
  if (name === "splitAfterAt") return range(Math.max(0, length - 1)).map((i) => [i]);
  throw new Error(`Unknown method ${name}`);
};

export const heldOutCases = (name) => {
  const cases = [];
  for (const length of HELD_LENGTHS) {
    for (const layout of LAYOUTS) {
      for (const spec of argLists(name, length, cases.length)) {
        const k = cases.length;
        cases.push({
          name: `${layout}, length ${length}, args ${JSON.stringify(spec)}`,
          layout,
          length,
          args: spec,
          build({ DLNode }) {
            const list = makeDL(DLNode, heldValues(length, k));
            const head = list[0];
            const middle = list[Math.floor(length / 2)];
            const roots = { receiver: head, alias: head, middle };
            if (layout === "interior") {
              const p = makeDL(DLNode, [7, 8]);
              roots.outer = p[0];
            }
            if (layout === "shared") {
              const d1 = makeDL(DLNode, [77, 88]);
              const d2 = makeDL(DLNode, [-5, 6]);
              Object.assign(roots, { extra: d1[0], detached: d2[0] });
            }
            let args = spec;
            if (name === "concat") {
              let other = null;
              if (spec[0] === "single") other = makeDL(DLNode, [501])[0];
              if (spec[0] === "three") other = makeDL(DLNode, [511, 512, 513])[0];
              if (spec[0] === "detached") {
                const extraPrefix = makeDL(DLNode, [521, 522]);
                roots.otherPrefix = extraPrefix[0];
                other = makeDL(DLNode, [531, 532, 533])[0];
              }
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
