// Summarizes results-sweep-<values>.json (and results-diag-*.json) for README.md: the item sets that
// agree on every held-out input, per method and value set; stages; terms in readable form.
// Usage (this directory): node analyze.mjs [--rows]   (writes summary.json, prints Markdown)
import fs from 'node:fs';
import { readable } from '../2026-11-18-recursion-check/paper-five/readable.mjs';
const show = (t) => { try { return readable(t); } catch { return t; } };
const methods = ['dllPushBack', 'dllPopBack', 'dllSetAt', 'dllInsert', 'dllPrepend'];
const load = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
const sets = (rows) => rows.map((r) => `{${r.items.join(',')}}`).join('、') || 'なし';
const ok = (r) => r.heldout && r.heldout.split('/')[0] === r.heldout.split('/')[1];
const out = { sweep: {}, diag: {} };
const lines = [];
for (const values of ['default', 'alt']) {
  const res = load(`results-sweep-${values}.json`);
  if (!res) continue;
  lines.push(`\n## values=${values}  pinned run_payload ${res.pinned.run_payload.slice(0, 12)} adapter ${res.pinned.adapter.slice(0, 12)}`);
  for (const m of methods) {
    const rows = res.rows.filter((r) => r.method === m);
    if (!rows.length) continue;
    const stages = {};
    for (const r of rows) stages[r.stage] = (stages[r.stage] ?? 0) + 1;
    const good = rows.filter(ok);
    // dllInsert secondary metric: held-out inputs other than inserting after the last node.
    const nonEnd = (r) => {
      if (!r.mismatches) return null;
      const bad = r.mismatches.filter((x) => { const mm = /length (\d+), args \[(\d+),/.exec(x.case); return !(mm && Number(mm[2]) === Number(mm[1]) - 1); });
      return bad.length;
    };
    const secondary = m === 'dllInsert' ? rows.filter((r) => r.stage === 'passed' && nonEnd(r) === 0) : null;
    out.sweep[`${values}/${m}`] = { total: rows.length, stages, good: good.map((r) => r.items), secondary: secondary?.map((r) => r.items),
      bySize: [1, 2, 3].map((s) => `${good.filter((r) => r.items.length === s).length}/${rows.filter((r) => r.items.length === s).length}`) };
    lines.push(`\n### ${m} (${values}) stages ${JSON.stringify(stages)}; correct by size ${out.sweep[`${values}/${m}`].bySize.join(' ')}`);
    lines.push(`correct: ${sets(good)}`);
    if (secondary) lines.push(`correct excluding inserts after the last node: ${sets(secondary)}`);
    if (process.argv.includes('--rows')) {
      for (const r of rows) {
        const kinds = {};
        for (const x of r.mismatches ?? []) kinds[x.kind] = (kinds[x.kind] ?? 0) + 1;
        const terms = (r.holes ?? []).map((h) => (h.term ? show(h.term) : `${h.name}: FAILED ${String(h.error).slice(0, 120)}`)).join(' | ');
        lines.push(`- {${r.items}} ${r.stage} ${r.heldout ?? ''} ${Object.keys(kinds).length ? JSON.stringify(kinds) : ''} ${r.seconds}s ${r.error ? 'ERR ' + String(r.error).slice(0, 160) : ''}\n    ${terms}`);
      }
    }
  }
  const d = load(`results-diag-${values}.json`);
  if (d) {
    lines.push(`\n### diagnostics (${values})`);
    for (const r of d.rows) lines.push(`- ${r.method} {${r.items}} ${r.stage} ${r.heldout ?? ''} ${r.error ? String(r.error).slice(0, 200) : ''}`);
    out.diag[values] = d.rows.map((r) => ({ method: r.method, items: r.items, stage: r.stage, error: r.error }));
  }
}
fs.writeFileSync('summary.json', JSON.stringify(out, null, 1));
console.log(lines.join('\n'));
