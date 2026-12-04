// Acceptance probe (no search) for Union-Find and circular lists; see admit-lib.mjs for what is checked.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, v, c, iff, load } from './admit-lib.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const R = join(here, '../../../../..');
const { parseJsonSynthesisSpec, prepareJsonSynthesisJob } = await import(join(R, 'external/escher-ts/dist/components/user-friendly-json.js'));

// ---------------- the probes ----------------
const results = [];

// Union-Find: unionRoots_h1 = root(other). Signature (thisRef, nodeHeap, parentHeap, rankHeap, other, hole0).
{
  class UF { constructor() { this.parent = null; this.rank = 0; } }
  const task = load('unionRoots', 1);
  const H = [v('nodeHeap'), v('parentHeap'), v('rankHeap')];
  const parentOf = (x) => c('parentOf', x, v('nodeHeap'), v('nodeHeap'));
  const rec = (self, other) => c('unionRoots_h1', self, ...H, other, v('hole0'));
  const base = (els) => iff(c('isNull', parentOf(v('other'))), v('other'), els);
  const terms = [
    ['(a) receiver kept, other climbs: rec(this, other.parent)', base(rec(v('thisRef'), parentOf(v('other'))))],
    ['(b) receiver jumps to other.parent: rec(other.parent, other.parent)', base(rec(parentOf(v('other')), parentOf(v('other'))))],
    ['(c) receiver jumps to other: rec(other, other.parent)', base(rec(v('other'), parentOf(v('other'))))],
  ];
  // Further inputs: chain a (this side) and chain b (other side), depths 0..3 each.
  const jsInputs = [];
  for (let dt = 0; dt <= 3; dt += 1) for (let dother = 0; dother <= 3; dother += 1) {
    jsInputs.push({ name: `this@${dt} other@${dother}`, run(method) {
      const chain = (n) => { const ns = Array.from({ length: n + 1 }, () => new UF()); ns.forEach((x, i) => { if (i) x.parent = ns[i - 1]; }); return ns; };
      const a = chain(3), b = chain(3);
      return a[dt][method](b[dother], a[0]) === b[0];
    } });
  }
  for (const [label, body] of terms) results.push({ probe: 'unionRoots_h1', rows: check({ task, label, body, jsInputs, Cls: UF }) });
}

// Union-Find, this side with self-loop roots: unionRoots_h0 = root(this), base case parent === this.
{
  class UF { constructor() { this.parent = null; this.rank = 0; } }
  const task = load('unionRoots', 0);
  // Rewrite the demonstrations so that every root points to itself.
  for (const [args] of task.spec.examples) {
    // The pointer is held both in each object's fields and in the field heap.
    const [, objects, parentHeap] = args;
    parentHeap.forEach((p, i) => { if (p.ref === -1) { parentHeap[i] = { ref: i }; objects[i].object.fields.parent = { ref: i }; } });
  }
  task.job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(task.spec)));
  const H = [v('nodeHeap'), v('parentHeap'), v('rankHeap')];
  const parentOf = (x) => c('parentOf', x, v('nodeHeap'), v('nodeHeap'));
  const body = iff(c('equal', parentOf(v('thisRef')), v('thisRef')), v('thisRef'), c('unionRoots_h0', parentOf(v('thisRef')), ...H, v('other')));
  const jsInputs = [];
  for (let d = 0; d <= 5; d += 1) jsInputs.push({ name: `depth ${d}`, run(method) {
    const ns = Array.from({ length: 6 }, () => new UF()); ns.forEach((x, i) => { x.parent = i ? ns[i - 1] : x; });
    return ns[d][method](ns[0]) === ns[0];
  } });
  results.push({ probe: 'unionRoots_h0 with self-loop roots', rows: check({ task, label: 'rec(this.parent) until parent === this', body, jsInputs, Cls: UF }) });
}

// Circular list: cSetBefore_h0 = the node whose next is target. Signature (thisRef, nodeHeap, nextHeap, valHeap, target, v).
for (const name of ['cSetBefore', 'cSetBeforeAcyclic']) {
  class Node { constructor() { this.next = null; this.val = 0; } }
  const task = load(name, 0);
  const H = [v('nodeHeap'), v('nextHeap'), v('valHeap')];
  const nextOf = (x) => c('nextOf', x, v('nodeHeap'), v('nodeHeap'));
  const cond = c('equal', v('target'), nextOf(v('thisRef')));
  const terms = [
    ['(a) intended: rec(this.next, target, v)', iff(cond, v('thisRef'), c(`${name}_h0`, nextOf(v('thisRef')), ...H, v('target'), v('v')))],
    ['(b) v as fuel: rec(this.next, target, v-1)', iff(cond, v('thisRef'), c(`${name}_h0`, nextOf(v('thisRef')), ...H, v('target'), c('dec', v('v'))))],
  ];
  const circular = name === 'cSetBefore';
  const jsInputs = [];
  for (const length of [2, 3, 6]) for (let k = 0; k < length; k += 1) for (const val of [1, 2000]) {
    if (!circular && k === 0) continue;
    jsInputs.push({ name: `length ${length} target ${k} v ${val}`, run(method) {
      const ns = Array.from({ length }, () => new Node()); ns.forEach((x, i) => { x.next = ns[i + 1] ?? (circular ? ns[0] : null); });
      return ns[0][method](ns[k], val) === ns[(k - 1 + length) % length];
    } });
  }
  for (const [label, body] of terms) results.push({ probe: `${name}_h0`, rows: check({ task, label, body, jsInputs, Cls: Node }) });
}

fs.writeFileSync(join(here, 'admit-result.json'), JSON.stringify(results, null, 1));
for (const r of results) for (const row of r.rows) console.log(r.probe, JSON.stringify(row));
