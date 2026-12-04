// Runs the methods adopted by run_payload on inputs outside the demonstrations and compares the whole
// result with a reference implementation run on an identical copy: every own property of every node
// (references compared by node position, other values with Object.is) and the return value.
import fs from 'node:fs';
const load = (name) => { const t = fs.readFileSync(new URL(`./${name}.out`, import.meta.url), 'utf8'); return JSON.parse(t.slice(t.indexOf('{', t.indexOf('HTTP ')))); };
const methodsOf = (response) => new Function('"use strict"; return ({' + [...response.code, response.composed_method_code].join(',\n') + '});')();

const sameState = (got, want, gotNodes, wantNodes) => {
  const encode = (value, nodes) => (value !== null && typeof value === 'object' ? { node: nodes.indexOf(value) } : { value });
  const eq = (a, b) => ('node' in a) === ('node' in b) && (('node' in a) ? a.node === b.node : Object.is(a.value, b.value));
  if (!eq(encode(got, gotNodes), encode(want, wantNodes))) return false;
  return gotNodes.every((node, i) => {
    const a = Object.getOwnPropertyDescriptors(node), b = Object.getOwnPropertyDescriptors(wantNodes[i]);
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => k in b && eq(encode(a[k].value, gotNodes), encode(b[k].value, wantNodes)));
  });
};

const run = ({ name, response, fields, cases, reference }) => {
  class Node { constructor(v) { for (const f of fields) this[f] = null; this.val = v; } }
  Object.assign(Node.prototype, methodsOf(response));
  let ok = 0;
  for (const { length, args } of cases) {
    const build = () => { const nodes = Array.from({ length }, (_, i) => new Node(i * 3 - 7)); nodes.forEach((n, i) => { for (const f of fields) n[f] = nodes[i + 1] ?? null; }); return nodes; };
    const got = build(), want = build();
    const gotReturn = got[0][response.composed_method_code.match(/^(\w+)\(/)[1]](...args);
    const wantReturn = reference(want, ...args);
    if (sameState(gotReturn, wantReturn, got, want)) ok += 1;
  }
  return `${ok}/${cases.length}`;
};

const dropCases = []; for (let length = 2; length <= 60; length += 1) for (let k = 1; k < length; k += 1) dropCases.push({ length, args: [k] });
const popCases = []; for (let length = 2; length <= 200; length += 1) popCases.push({ length, args: [] });
const out = {
  'dropBack(Set)': run({ name: 'dropBack', response: load('dropBack-Set'), fields: ['next'], cases: dropCases,
    reference: (nodes, k) => { nodes[nodes.length - k - 1].next = null; return undefined; } }),
  'dropBack(k)': run({ name: 'dropBack', response: load('dropBack-k'), fields: ['next'], cases: dropCases,
    reference: (nodes, k) => { nodes[nodes.length - k - 1].next = null; return undefined; } }),
  'dropBack(__refsynNext)': run({ name: 'dropBack', response: load('dropBack-__refsynNext'), fields: ['next'], cases: dropCases,
    reference: (nodes, k) => { nodes[nodes.length - k - 1].next = null; return undefined; } }),
  'popBack(next=alt)': run({ name: 'popBack', response: load('popBack-next-alt'), fields: ['next', 'alt'], cases: popCases,
    reference: (nodes) => { const p = nodes[nodes.length - 2]; p.next = null; p.alt = null; return undefined; } }),
};
const note = 'all own properties of every node and the return value, against a reference implementation; dropBack: length 2..60, k 1..length-1; popBack: length 2..200 with alt equal to next';
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(new URL('./held-out.json', import.meta.url), JSON.stringify({ note, results: out }, null, 1));
