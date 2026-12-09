import test from 'node:test';
import assert from 'node:assert/strict';
import { compileRefsynMethod, runRefsynTasks, SCALAR_ARGS } from './refsyn-escher-adapter.mjs';
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from '../external/escher-ts/dist/components/user-friendly-json.js';

// class Node { next; val }, encoded as src/pbe_problem.rs does. `order` lists node ids from head to
// tail, so the same list can be given ids in any layout.
const ref = (index) => ({ ref: index === null ? -1 : index });
const listArgs = (order, vals) => {
  const nextOfId = new Map(order.map((id, pos) => [id, pos + 1 < order.length ? order[pos + 1] : null]));
  const ids = [...order].sort((a, b) => a - b);
  return [
    ref(order[0]),
    ids.map((id) => ({ object: { className: 'Node', fields: { next: ref(nextOfId.get(id)), val: ref(id) } } })),
    ids.map((id) => ref(nextOfId.get(id))),
    ids.map((id) => vals[order.indexOf(id)]),
  ];
};
const task = (name, returnType, examples, components = ['isNull']) => ({
  name,
  category: 'refsyn',
  classes: [{ name: 'Node', fields: { next: 'Ref[Object[Node]]', val: 'Ref[Int]' } }],
  exposeClassComponents: false,
  autoClassFieldComponents: true,
  strictFieldAccess: true,
  signature: {
    returnType,
    autoExpandClassSignature: { className: 'Node', thisRefName: 'thisRef', classHeapName: 'nodeHeap', fieldHeapNames: { next: 'nextHeap', val: 'valHeap' } },
  },
  components: components.map((c) => ({ name: c, kind: 'libraryRef', ref: c })),
  examples,
  refsynMeta: {
    jsMethodName: name, className: 'Node', thisRefName: 'thisRef', classHeapName: 'nodeHeap',
    valueFields: ['val'], pointerFields: ['next'], fieldHeapNames: { next: 'nextHeap', val: 'valHeap' }, explicitArgs: [],
  },
});

class Node {
  constructor(val, next = null) { this.val = val; this.next = next; }
}
const install = (code) => {
  const methods = new Function('"use strict"; return ({' + code + '});')();
  for (const [key, value] of Object.entries(methods)) Node.prototype[key] = value;
  return Object.keys(methods)[0];
};
const makeList = (length) => {
  const nodes = [];
  let head = null;
  for (let i = length - 1; i >= 0; i -= 1) { head = new Node(i, head); nodes.unshift(head); }
  return nodes;
};

const v = (name) => ({ kind: 'var', name });
const c = (name, ...args) => ({ kind: 'component', name, args });
const iff = (condition, thenBranch, elseBranch) => ({ kind: 'if', condition, thenBranch, elseBranch });
const heapVars = [v('nodeHeap'), v('nextHeap'), v('valHeap')];
const nextOf = (o) => c('nextOf', o, v('nodeHeap'), v('nextHeap'));

test('the recursion measure does not depend on how reference ids are laid out', () => {
  // Ids given from the head: a head-to-tail recursion moves to larger ids, which the old id order rejected.
  const examples = [4, 3, 2].map((length) => {
    const order = Array.from({ length }, (_, i) => i);
    return [listArgs(order, order.map((id) => 10 * id)), ref(order[length - 2])];
  });
  const [outcome] = runRefsynTasks([task('popBack_h0', 'Ref[Object[Node]]', examples)]);
  assert.equal(outcome.success, true, outcome.error);
  assert.match(outcome.rendered, /popBack_h0\(nextOf/);
  install(outcome.compiled_js);
  for (let length = 2; length <= 50; length += 1) {
    const nodes = makeList(length);
    assert.equal(nodes[0].popBack_h0(), nodes[length - 2]);
  }
});

test('a recursive helper may recurse on a null receiver and calls itself without the method', () => {
  const name = 'length_h0';
  const spec = task(name, 'Int', [[listArgs([0], [1]), 1]], ['isNull', 'zero', 'inc']);
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec)));
  const body = iff(c('isNull', v('thisRef')), c('zero'), c('inc', c(name, nextOf(v('thisRef')), ...heapVars)));
  install(compileRefsynMethod(spec, job, body, ['next']));
  // The whole-method validator counts calls to the helper method; inner calls must not reach it.
  const original = Node.prototype[name];
  let calls = 0;
  Node.prototype[name] = function (...args) { calls += 1; return original.apply(this, args); };
  try {
    assert.equal(makeList(5)[0][name](), 5);
    assert.equal(calls, 1);
  } finally {
    Node.prototype[name] = original;
  }
});

test('a recursive helper stops on a cycle that the measure does not shrink', () => {
  const name = 'last_h0';
  const spec = task(name, 'Ref[Object[Node]]', [[listArgs([0], [1]), ref(0)]]);
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec)));
  const body = iff(c('isNull', nextOf(v('thisRef'))), v('thisRef'), c(name, nextOf(v('thisRef')), ...heapVars));
  install(compileRefsynMethod(spec, job, body, ['next']));
  const nodes = makeList(4);
  nodes[3].next = nodes[0];
  assert.throws(() => nodes[0][name](), /recursion does not shrink its receiver/);
});

test('a recursive term is refused without a measure or when it swaps a heap argument', () => {
  const name = 'last_h1';
  const spec = task(name, 'Ref[Object[Node]]', [[listArgs([0], [1]), ref(0)]]);
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec)));
  const recurse = (heaps) => iff(c('isNull', nextOf(v('thisRef'))), v('thisRef'), c(name, nextOf(v('thisRef')), ...heaps));
  assert.throws(() => compileRefsynMethod(spec, job, recurse(heapVars)), /needs a recursion measure/);
  assert.throws(
    () => compileRefsynMethod(spec, job, recurse([v('nodeHeap'), v('nodeHeap'), v('valHeap')]), ['next']),
    /must pass heap 'nextHeap' unchanged/,
  );
});

// ---------- tasks with explicit arguments, without pointer fields, and with two equal pointer fields ----------
const genericTask = ({ name, returnType, fields, pointerFields, valueFields, args = [], examples, components }) => {
  const fieldHeapNames = Object.fromEntries(Object.keys(fields).map((f) => [f, `${f}Heap`]));
  return {
    name,
    category: 'refsyn',
    classes: [{ name: 'Node', fields }],
    exposeClassComponents: false,
    autoClassFieldComponents: true,
    strictFieldAccess: true,
    signature: {
      returnType,
      args: args.map((a) => ({ name: a.name, type: a.type })),
      autoExpandClassSignature: { className: 'Node', thisRefName: 'thisRef', classHeapName: 'nodeHeap', fieldHeapNames },
    },
    components: components.map((c) => ({ name: c, kind: 'libraryRef', ref: c })),
    examples,
    refsynMeta: {
      jsMethodName: name, className: 'Node', thisRefName: 'thisRef', classHeapName: 'nodeHeap',
      valueFields, pointerFields, fieldHeapNames,
      explicitArgs: args.map((a) => ({ name: a.name, legacyType: a.type === 'Int' ? 'Int' : 'Ptr', taskType: a.type })),
    },
  };
};

// Internal names of the recursion, and global names the emitted code reads.
for (const argName of ['n', '__refsynNext', '__refsynSelf', '__refsynCount', '__refsynRec', 'Set', 'Math', 'RangeError', 'undefined']) {
  test(`an explicit argument named ${argName} keeps its meaning inside a recursive helper`, () => {
    const name = 'walk_h0';
    const spec = genericTask({
      name, returnType: 'Int', fields: { next: 'Ref[Object[Node]]', val: 'Ref[Int]' }, pointerFields: ['next'], valueFields: ['val'],
      args: [{ name: argName, type: 'Int' }], components: ['isNull'],
      examples: [[[...listArgs([0], [1]), 7], 7]],
    });
    const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec)));
    const heaps = job.inputNames.slice(1, -1).map(v);
    const body = iff(c('isNull', v('thisRef')), v(argName), c(name, nextOf(v('thisRef')), ...heaps, v(argName)));
    const method = install(compileRefsynMethod(spec, job, body, ['next']));
    assert.equal(makeList(4)[0][method](7), 7);
  });
}

for (const argName of ['n', 'Math', 'RangeError']) {
test(`a recursion that only lowers an integer argument named ${argName} synthesizes without pointer fields`, () => {
  const name = 'sum_h0';
  // class Node { val }: sum_h0(n) = n + (n-1) + ... + 0, with the receiver unchanged.
  const args = (n) => [ref(0), [{ object: { className: 'Node', fields: { val: ref(0) } } }], [5], n];
  const spec = genericTask({
    name, returnType: 'Int', fields: { val: 'Ref[Int]' }, pointerFields: [], valueFields: ['val'],
    args: [{ name: argName, type: 'Int' }], components: ['isZero', 'zero', 'dec', 'plus'],
    examples: [0, 1, 2, 3, 4].map((n) => [args(n), (n * (n + 1)) / 2]),
  });
  spec.components = spec.components.filter((comp) => comp.name !== 'plus').concat([{ name: 'plus', kind: 'intBinary', op: 'add' }]);
  const [outcome] = runRefsynTasks([spec]);
  assert.equal(outcome.success, true, outcome.error);
  assert.match(outcome.rendered, /sum_h0\(/);
  const method = install(outcome.compiled_js);
  const original = Node.prototype[method];
  let calls = 0;
  Node.prototype[method] = function (...a) { calls += 1; return original.apply(this, a); };
  try {
    assert.equal(new Node(5)[method](30), 465);
    assert.equal(calls, 1);
  } finally {
    Node.prototype[method] = original;
  }
});
}

test('two pointer fields that coincide on the demonstrations still give a translatable recursion', () => {
  const name = 'pen_h0';
  // class Node { next; alt; val } with alt == next on every demonstration.
  const demo = (length) => {
    const nexts = Array.from({ length }, (_, i) => (i + 1 < length ? i + 1 : null));
    return [[
      ref(0),
      nexts.map((nx, i) => ({ object: { className: 'Node', fields: { next: ref(nx), alt: ref(nx), val: ref(i) } } })),
      nexts.map(ref), nexts.map(ref), nexts.map((_, i) => 10 * i),
    ], ref(length - 2)];
  };
  const spec = genericTask({
    name, returnType: 'Ref[Object[Node]]', fields: { next: 'Ref[Object[Node]]', alt: 'Ref[Object[Node]]', val: 'Ref[Int]' },
    pointerFields: ['next', 'alt'], valueFields: ['val'], components: ['isNull'], examples: [4, 3, 2].map(demo),
  });
  const [outcome] = runRefsynTasks([spec]);
  assert.equal(outcome.success, true, outcome.error);
  assert.match(outcome.rendered, /pen_h0\(/);
  const method = install(outcome.compiled_js);
  for (let length = 2; length <= 30; length += 1) {
    const nodes = makeList(length);
    for (const node of nodes) node.alt = node.next;
    assert.equal(nodes[0][method](), nodes[length - 2]);
  }
});

test('a helper recursing on its integer argument stops when the argument does not shrink', () => {
  const name = 'spin_h0';
  const spec = genericTask({
    name, returnType: 'Int', fields: { val: 'Ref[Int]' }, pointerFields: [], valueFields: ['val'],
    args: [{ name: 'n', type: 'Int' }], components: ['isZero'],
    examples: [[[ref(0), [{ object: { className: 'Node', fields: { val: ref(0) } } }], [5], 0], 0]],
  });
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec)));
  const heaps = job.inputNames.slice(1, -1).map(v);
  const body = iff(c('isZero', v('n')), v('n'), c(name, v('thisRef'), ...heaps, v('n')));
  const method = install(compileRefsynMethod(spec, job, body, SCALAR_ARGS));
  assert.equal(new Node(5)[method](0), 0);
  assert.throws(() => new Node(5)[method](3), /recursion does not shrink its arguments/);
});

test('a measure whose search overflows the stack is skipped, not fatal to the hole', () => {
  // The integer measure admits recursion that lowers `t` by one; with values in the thousands,
  // evaluating such candidates overflows the stack. The pointer-field measure must still answer.
  const name = 'find_h0';
  const vals = [1105, 1213, 1371, 1419, 1540, 1633, 1708];
  const demo = (length, target) => {
    const nexts = Array.from({ length }, (_, i) => (i + 1 < length ? i + 1 : null));
    return [[ref(0),
      nexts.map((nx, i) => ({ object: { className: 'Node', fields: { next: ref(nx), val: ref(i) } } })),
      nexts.map(ref), vals.slice(0, length), vals[target]], ref(target)];
  };
  const spec = genericTask({
    name, returnType: 'Ref[Object[Node]]', fields: { next: 'Ref[Object[Node]]', val: 'Ref[Int]' }, pointerFields: ['next'], valueFields: ['val'],
    args: [{ name: 't', type: 'Int' }], components: ['isNull', 'equal', 'and', 'or', 'not', 'isZero', 'isNonNeg', 'zero', 'inc', 'dec', 'nthNextRef'],
    examples: [demo(1, 0), demo(4, 1), demo(7, 6), demo(5, 3)],
  });
  const [outcome] = runRefsynTasks([spec]);
  // Whether a term is found within the budget is not the point; the stack overflow must not escape.
  assert.doesNotMatch(outcome.error ?? '', /call stack/);
});

test('default passthrough generalizes index traversal across multi-pointer heaps and honors standard override', () => {
  const name = 'atIdx_h0';
  const demo = (length, target) => {
    const nexts = Array.from({ length }, (_, i) => (i + 1 < length ? i + 1 : null));
    const prevs = Array.from({ length }, (_, i) => (i > 0 ? i - 1 : null));
    return [[
      ref(0),
      nexts.map((nx, i) => ({ object: { className: 'Node', fields: { next: ref(nx), prev: ref(prevs[i]), val: ref(i) } } })),
      nexts.map(ref),
      prevs.map(ref),
      nexts.map((_, i) => 100 + 7 * i),
      target,
    ], ref(target)];
  };
  const spec = genericTask({
    name,
    returnType: 'Ref[Object[Node]]',
    fields: { next: 'Ref[Object[Node]]', prev: 'Ref[Object[Node]]', val: 'Ref[Int]' },
    pointerFields: ['next', 'prev'],
    valueFields: ['val'],
    args: [{ name: 'i', type: 'Int' }],
    components: ['isZero', 'dec'],
    examples: [demo(2, 0), demo(4, 2), demo(5, 1), demo(6, 3)],
  });

  const [ptOutcome] = runRefsynTasks([spec], { quiet: true, maxCost: 10, timeoutMs: 2000 });
  assert.equal(ptOutcome.success, true, ptOutcome.error);
  assert.match(ptOutcome.rendered, /atIdx_h0\(/);
  const method = install(ptOutcome.compiled_js);
  for (let length = 1; length <= 20; length += 1) {
    const nodes = makeList(length);
    for (let k = 1; k < length; k += 1) nodes[k].prev = nodes[k - 1];
    for (let i = 0; i < length; i += 1) {
      assert.equal(nodes[0][method](i), nodes[i]);
    }
  }

  const [stdOutcome] = runRefsynTasks([spec], {
    quiet: true,
    maxCost: 10,
    timeoutMs: 2000,
    recursiveArgCostMode: 'standard',
  });
  assert.equal(stdOutcome.success, false);
});

// ---------- recursion on an explicit reference argument ----------
// The receiver is a lone node; `other` heads a separate list and the helper returns its last node, so
// only the count reachable from `other` can shrink (as when union-find walks `other` up to its root).
const lastOfOtherTask = () => {
  const demo = (length) => {
    const nexts = [null, ...Array.from({ length }, (_, i) => (i + 1 < length ? i + 2 : null))];
    return [[
      ref(0),
      nexts.map((nx, i) => ({ object: { className: 'Node', fields: { next: ref(nx), val: ref(i) } } })),
      nexts.map(ref), nexts.map((_, i) => 10 * i), ref(1),
    ], ref(length)];
  };
  return genericTask({
    name: 'lastOf_h0', returnType: 'Ref[Object[Node]]', fields: { next: 'Ref[Object[Node]]', val: 'Ref[Int]' },
    pointerFields: ['next'], valueFields: ['val'], args: [{ name: 'other', type: 'Ref[Object[Node]]' }],
    components: ['isNull'], examples: [1, 3, 4].map(demo),
  });
};

test('a helper may recurse on an explicit reference argument whose reachable count shrinks', () => {
  const [outcome] = runRefsynTasks([lastOfOtherTask()]);
  assert.equal(outcome.success, true, outcome.error);
  assert.match(outcome.rendered, /lastOf_h0\(@thisRef, @nodeHeap, @nextHeap, @valHeap, nextOf\(@other/);
  const method = install(outcome.compiled_js);
  const lone = new Node(-1);
  for (let length = 1; length <= 30; length += 1) {
    const nodes = makeList(length);
    assert.equal(lone[method](nodes[0]), nodes[length - 1]);
  }
});

test('a helper recursing on a reference argument stops on a cycle that the measure does not shrink', () => {
  const spec = lastOfOtherTask();
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec)));
  const heaps = job.inputNames.slice(1, -1).map(v);
  const body = iff(c('isNull', nextOf(v('other'))), v('other'), c('lastOf_h0', v('thisRef'), ...heaps, nextOf(v('other'))));
  const method = install(compileRefsynMethod(spec, job, body, { explicitIndex: 0, fields: ['next'] }));
  const nodes = makeList(4);
  assert.equal(new Node(-1)[method](nodes[0]), nodes[3]);
  nodes[3].next = nodes[0];
  assert.throws(() => new Node(-1)[method](nodes[0]), /recursion does not shrink its reference argument/);
});
