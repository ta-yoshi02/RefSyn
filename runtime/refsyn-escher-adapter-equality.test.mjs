import test from 'node:test';
import assert from 'node:assert/strict';
import { runRefsynTasks } from './refsyn-escher-adapter.mjs';

// The second hole of dllPushBack(x) on class DNode { next, prev, val }, as RefSyn sent it
// (generated demonstrations of lengths 1, 4 and 7). The polymorphic `equal` could compare two
// field heaps, which holds only on the one-node demonstration; such a term cannot be translated.
const dllPushBackTail = {"name":"dllPushBack_h1","category":"refsyn","classes":[{"name":"DNode","fields":{"next":"Ref[Object[DNode]]","prev":"Ref[Object[DNode]]","val":"Ref[Int]"}}],"exposeClassComponents":false,"autoClassFieldComponents":true,"strictFieldAccess":true,"signature":{"returnType":"Ref[Object[DNode]]","args":[{"name":"x","type":"Int"},{"name":"created0","type":"Ref[Object[DNode]]"},{"name":"hole0","type":"Int"}],"autoExpandClassSignature":{"className":"DNode","thisRefName":"thisRef","classHeapName":"nodeHeap","fieldHeapNames":{"next":"nextHeap","prev":"prevHeap","val":"valHeap"}}},"components":[{"name":"isNull","kind":"libraryRef","ref":"isNull"},{"name":"equal","kind":"libraryRef","ref":"equal"},{"name":"and","kind":"libraryRef","ref":"and"},{"name":"or","kind":"libraryRef","ref":"or"},{"name":"not","kind":"libraryRef","ref":"not"},{"name":"isZero","kind":"libraryRef","ref":"isZero"},{"name":"isNonNeg","kind":"libraryRef","ref":"isNonNeg"},{"name":"zero","kind":"libraryRef","ref":"zero"},{"name":"inc","kind":"libraryRef","ref":"inc"},{"name":"dec","kind":"libraryRef","ref":"dec"},{"name":"nthNextRef","kind":"libraryRef","ref":"nthNextRef"}],"examples":[[[{"ref":0},[{"object":{"className":"DNode","fields":{"next":{"ref":-1},"prev":{"ref":-1},"val":{"ref":0}}}},{"object":{"className":"DNode","fields":{"next":{"ref":-1},"prev":{"ref":-1},"val":{"ref":1}}}}],[{"ref":-1},{"ref":-1}],[{"ref":-1},{"ref":-1}],[5,{"error":true}],300,{"ref":1},300],{"ref":0}],[[{"ref":0},[{"object":{"className":"DNode","fields":{"next":{"ref":1},"prev":{"ref":-1},"val":{"ref":0}}}},{"object":{"className":"DNode","fields":{"next":{"ref":2},"prev":{"ref":0},"val":{"ref":1}}}},{"object":{"className":"DNode","fields":{"next":{"ref":3},"prev":{"ref":1},"val":{"ref":2}}}},{"object":{"className":"DNode","fields":{"next":{"ref":-1},"prev":{"ref":2},"val":{"ref":3}}}},{"object":{"className":"DNode","fields":{"next":{"ref":-1},"prev":{"ref":-1},"val":{"ref":4}}}}],[{"ref":1},{"ref":2},{"ref":3},{"ref":-1},{"ref":-1}],[{"ref":-1},{"ref":0},{"ref":1},{"ref":2},{"ref":-1}],[-40,33,8,60,{"error":true}],301,{"ref":4},301],{"ref":3}],[[{"ref":0},[{"object":{"className":"DNode","fields":{"next":{"ref":1},"prev":{"ref":-1},"val":{"ref":0}}}},{"object":{"className":"DNode","fields":{"next":{"ref":2},"prev":{"ref":0},"val":{"ref":1}}}},{"object":{"className":"DNode","fields":{"next":{"ref":3},"prev":{"ref":1},"val":{"ref":2}}}},{"object":{"className":"DNode","fields":{"next":{"ref":4},"prev":{"ref":2},"val":{"ref":3}}}},{"object":{"className":"DNode","fields":{"next":{"ref":5},"prev":{"ref":3},"val":{"ref":4}}}},{"object":{"className":"DNode","fields":{"next":{"ref":6},"prev":{"ref":4},"val":{"ref":5}}}},{"object":{"className":"DNode","fields":{"next":{"ref":-1},"prev":{"ref":5},"val":{"ref":6}}}},{"object":{"className":"DNode","fields":{"next":{"ref":-1},"prev":{"ref":-1},"val":{"ref":7}}}}],[{"ref":1},{"ref":2},{"ref":3},{"ref":4},{"ref":5},{"ref":6},{"ref":-1},{"ref":-1}],[{"ref":-1},{"ref":0},{"ref":1},{"ref":2},{"ref":3},{"ref":4},{"ref":5},{"ref":-1}],[-2,27,44,-7,91,12,-25,{"error":true}],302,{"ref":7},302],{"ref":6}]],"refsynMeta":{"jsMethodName":"dllPushBack_h1","className":"DNode","thisRefName":"thisRef","classHeapName":"nodeHeap","valueFields":["val"],"pointerFields":["next","prev"],"boolFields":[],"fieldHeapNames":{"next":"nextHeap","prev":"prevHeap","val":"valHeap"},"explicitArgs":[{"name":"x","legacyType":"Int","taskType":"Int"},{"name":"created0","legacyType":"Ptr","taskType":"Ref[Object[DNode]]"},{"name":"hole0","legacyType":"Int","taskType":"Int"}]}};

const heapEquality = /equal\(@\w*Heap, @\w*Heap\)/;

test('equal does not compare heaps, so the hole is not answered by an untranslatable term', () => {
  const [outcome] = runRefsynTasks([dllPushBackTail]);
  assert.doesNotMatch(outcome.rendered ?? '', heapEquality);
  assert.doesNotMatch(outcome.error ?? '', /heap variable/);
});

const intTask = (examples, returnType, args) => ({
  name: 'same_h0', category: 'refsyn', classes: [{ name: 'Node', fields: { val: 'Ref[Int]' } }],
  exposeClassComponents: false, autoClassFieldComponents: true, strictFieldAccess: true,
  signature: { returnType, args, autoExpandClassSignature: { className: 'Node', thisRefName: 'thisRef', classHeapName: 'nodeHeap', fieldHeapNames: { val: 'valHeap' } } },
  components: ['equal', 'zero', 'inc'].map((c) => ({ name: c, kind: 'libraryRef', ref: c })),
  examples,
  refsynMeta: { jsMethodName: 'same_h0', className: 'Node', thisRefName: 'thisRef', classHeapName: 'nodeHeap', valueFields: ['val'], pointerFields: [], fieldHeapNames: { val: 'valHeap' },
    explicitArgs: args.map((a) => ({ name: a.name, legacyType: 'Int', taskType: a.type })) },
});
const receiver = [{ ref: 0 }, [{ object: { className: 'Node', fields: { val: { ref: 0 } } } }], [5]];

test('equal still compares integers', () => {
  const pairs = [[1, 1, 1], [1, 2, 0], [3, 3, 1], [4, 2, 0], [0, 0, 1]];
  const [outcome] = runRefsynTasks([intTask(pairs.map(([a, b, r]) => [[...receiver, a, b], r]), 'Int', [{ name: 'a', type: 'Int' }, { name: 'b', type: 'Int' }])]);
  assert.equal(outcome.success, true, outcome.error);
  assert.match(outcome.rendered, /equal\(@a, @b\)|equal\(@b, @a\)/);
});

test('equal still compares references and booleans', () => {
  const two = [[{ object: { className: 'Node', fields: { val: { ref: 0 } } } }, { object: { className: 'Node', fields: { val: { ref: 1 } } } }], [5, 6]];
  const refs = [[0, 0, 1], [0, 1, 0], [1, 1, 1], [1, 0, 0]];
  const refTask = intTask(refs.map(([t, o, r]) => [[{ ref: t }, ...two, { ref: o }], r]), 'Int', [{ name: 'o', type: 'Ref[Object[Node]]' }]);
  refTask.refsynMeta.explicitArgs = [{ name: 'o', legacyType: 'Ptr', taskType: 'Ref[Object[Node]]' }];
  const bools = [[true, true, 1], [true, false, 0], [false, false, 1], [false, true, 0]];
  const boolTask = intTask(bools.map(([a, b, r]) => [[...receiver, a, b], r]), 'Int', [{ name: 'a', type: 'Bool' }, { name: 'b', type: 'Bool' }]);
  boolTask.refsynMeta.explicitArgs = boolTask.refsynMeta.explicitArgs.map((a) => ({ ...a, legacyType: 'Bool' }));
  const [byRef, byBool] = runRefsynTasks([refTask, boolTask]);
  assert.equal(byRef.success, true, byRef.error);
  assert.match(byRef.rendered, /equal\((@thisRef, @o|@o, @thisRef)\)/);
  assert.equal(byBool.success, true, byBool.error);
  assert.match(byBool.rendered, /equal\((@a, @b|@b, @a)\)/);
});
