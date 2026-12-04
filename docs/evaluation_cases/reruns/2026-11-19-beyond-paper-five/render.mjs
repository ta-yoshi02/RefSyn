// Writes programs.md: the adopted code of every run in results.json (and the development probes).
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readable } from '../2026-11-18-recursion-check/paper-five/readable.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const sections = [
  ['主結果（事前に決めた条件）', 'results.json', 'runs'],
  ['開発用：equal を外した', 'dev/no-equal/results.json', 'dev/no-equal/runs'],
  ['開発用：実演の値を正の数にした', 'dev/positive/results.json', 'dev/positive/runs'],
  ['開発用：正の数の値、equal なし', 'dev/positive-no-equal/results.json', 'dev/positive-no-equal/runs'],
];
let md = '# 合成結果\n\n穴の式は escher-ts の項を JS 風に読み替えたもの（`readable.mjs`。ヒープ引数を省き、`nextOf(x, …)` を `x.next`、`nthNextRef` を `nthNext` と書く）。実際に実行したコードは各 `response.json` の `code`。\n';
for (const [title, file, runs] of sections) {
  if (!fs.existsSync(join(here, file))) continue;
  md += `\n## ${title}\n`;
  for (const r of JSON.parse(fs.readFileSync(join(here, file), 'utf8'))) {
    const resp = JSON.parse(fs.readFileSync(join(here, runs, r.program, 'response.json'), 'utf8'));
    md += `\n### ${r.program}（${r.heldout ? `評価用入力 ${r.heldout}` : `全体検証 ${r.validation}`}）\n\n\`\`\`js\n`;
    for (const e of resp.escher_results ?? []) {
      let line = e.error ? `${e.name}: 失敗（${e.error}）` : e.rendered;
      try { if (!e.error) line = readable(e.rendered); } catch { /* keep the raw term */ }
      md += `${line}\n`;
    }
    if (resp.composed_method_code) md += `\n${resp.composed_method_code}\n`;
    md += '```\n';
  }
}
fs.writeFileSync(join(here, 'programs.md'), md);
