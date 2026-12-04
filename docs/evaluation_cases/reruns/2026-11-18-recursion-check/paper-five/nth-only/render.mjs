// Writes programs.md for the nthNextRef-only condition from runs/*/<method>/response.json.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readable } from '../readable.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const rows = JSON.parse(fs.readFileSync(join(here, 'results.json'), 'utf8'));
const titles = { 'recorded-old': 'Kanon の記録のみ、HEAD 版（ID 順）', 'recorded-new': 'Kanon の記録のみ、C1 版', 'added-old': '反例を追加（開発用）、HEAD 版', 'added-new': '反例を追加（開発用）、C1 版' };
let md = '# nthNextRef だけを残した条件の合成結果\n\n部品は Escher 由来の基本部品とフィールドの部品に `nthNextRef` を加えたもの。穴の式の読み方は `../readable.mjs` のとおり（ヒープ引数を省き、`nextOf(x, …)` を `x.next`、`nthNextRef` を `nthNext` と書く）。\n';
for (const [key, title] of Object.entries(titles)) {
  md += `\n## ${title}\n`;
  for (const r of rows.filter((x) => `${x.demos}-${x.adapter}` === key)) {
    const resp = JSON.parse(fs.readFileSync(join(here, 'runs', key, r.method, 'response.json'), 'utf8'));
    const score = r.heldout ? `、評価用入力 ${r.heldout.score}、記録の参照入力 ${r.recorded15}` : '';
    md += `\n### ${r.method}（全体検証 ${r.validation}${score}）\n\n\`\`\`js\n`;
    for (const e of resp.escher_results ?? []) md += e.success ? `${readable(e.rendered)}\n` : `${e.name}: 合成できなかった（${e.error}）\n`;
    if (resp.composed_method_code) md += `\n${resp.composed_method_code}\n`;
    md += '```\n';
  }
}
fs.writeFileSync(join(here, 'programs.md'), md);
console.log(md);
