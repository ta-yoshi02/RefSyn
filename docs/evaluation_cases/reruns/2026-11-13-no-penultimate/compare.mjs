import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const dir = dirname(fileURLToPath(import.meta.url));
const results = {};
for (const condition of ['baseline', 'without']) {
  const response = JSON.parse(readFileSync(join(dir, `${condition}-response.json`), 'utf8'));
  const C = new Function(`return class Node { constructor(v) { this.val = v; this.next = null; } ${response.code.join('\n')} ${response.composed_method_code} }`)();
  const rows = [];
  for (let length = 2; length <= 10; length++) {
    for (const pattern of ['ascending', 'same', 'negative', 'alternating']) {
      const vals = Array.from({length}, (_, i) => pattern === 'same' ? 7 : pattern === 'negative' ? -i - 1 : pattern === 'alternating' ? i % 2 : i + 1);
      const nodes = vals.map(v => new C(v));
      nodes.forEach((n, i) => { n.next = nodes[i + 1] ?? null; });
      const indices = new Map(nodes.map((n, i) => [n, i]));
      const expected = vals.map((v, i) => ({val: v, next: i === length - 2 || i === length - 1 ? null : i + 1}));
      let returned, error = null;
      try { returned = nodes[0].popBack(); } catch (e) { error = String(e); }
      const actual = nodes.map(n => ({val:n.val, next: n.next === null ? null : indices.get(n.next) ?? 'foreign'}));
      rows.push({length, pattern, agrees: error === null && returned === undefined && JSON.stringify(actual) === JSON.stringify(expected), error, expected, actual});
    }
  }
  results[condition] = {passed: rows.filter(r => r.agrees).length, total: rows.length, rows};
}
writeFileSync(join(dir, 'comparison.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([k,v]) => [k,{passed:v.passed,total:v.total, passingLengths:[...new Set(v.rows.filter(r=>r.agrees).map(r=>r.length))]}])),null,2));
