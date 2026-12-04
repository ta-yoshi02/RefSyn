// Writes programs.md: every adopted method of this experiment, the composed method as generated and
// each hole as a short JS-like reading of its escher-ts term (heap arguments dropped). The reading
// is for people; the code that ran is the `code` field of each response.json.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));

import { readable } from './readable.mjs';

const sections = [
  ['Kanon の記録のみ、論文時点の部品（full）、C1 版', (m) => join(here, 'runs/full-new', m, 'response.json')],
  ['Kanon の記録のみ、4部品なし（base）、HEAD 版（ID 順）', (m) => join(here, 'runs/base-old', m, 'response.json')],
  ['Kanon の記録のみ、4部品なし、C1 版', (m) => join(here, 'runs/base-new', m, 'response.json')],
  ['反例を追加（開発用）、4部品なし、HEAD 版', (m) => join(here, 'counterexamples/runs/base-old', m, 'response.json')],
  ['反例を追加（開発用）、4部品なし、C1 版', (m) => join(here, 'counterexamples/runs/base-new', m, 'response.json')],
];
const scores = {};
for (const r of JSON.parse(fs.readFileSync(join(here, 'results.json'), 'utf8'))) scores[`${r.library}-${r.adapter}/${r.method}`] = `記録の参照15入力：${r.reference ?? '—'}`;
for (const r of JSON.parse(fs.readFileSync(join(here, 'counterexamples/results.json'), 'utf8'))) {
  const key = r.demos === 'added' ? `added-${r.adapter}/${r.method}` : `base-${r.adapter}/${r.method}`;
  const text = r.heldout ? `評価用入力：${r.heldout.score}` : `全体検証：${r.validation}`;
  scores[key] = scores[key] && r.demos !== 'added' ? `${scores[key]}、${text}` : text;
}
let md = '# 合成結果の一覧\n\n`render.mjs` が各 `response.json` から作った。穴の式は escher-ts の項を JS 風に読み替えたもので、ヒープ引数を省き、`nextOf(x, …)` を `x.next`、`loadInt(valHeap, valOf(x, …))` を `x.val`、`nthNextRef` を `nthNext` などと書いた。実際に実行したコードは各 `response.json` の `code` である。\n';
for (const [title, path] of sections) {
  md += `\n## ${title}\n`;
  for (const m of ['setAt', 'insert', 'append', 'prepend', 'popBack']) {
    const p = path(m);
    if (!fs.existsSync(p)) continue;
    const r = JSON.parse(fs.readFileSync(p, 'utf8'));
    const key = p.includes('counterexamples') ? `added-${p.includes('base-old') ? 'old' : 'new'}/${m}` : `${p.split('/runs/')[1].split('/')[0]}/${m}`;
    const extra = scores[key] && !scores[key].startsWith('全体検証') ? `、${scores[key]}` : '';
    md += `\n### ${m}（全体検証：${r.validation?.status}${extra}）\n\n\`\`\`js\n`;
    for (const e of r.escher_results ?? []) md += e.success ? `${readable(e.rendered)}\n` : `${e.name}: 合成できなかった（${e.error}）\n`;
    if (r.composed_method_code) md += `\n${r.composed_method_code}\n`;
    md += '```\n';
  }
}
fs.writeFileSync(join(here, 'programs.md'), md);
console.log(md);
