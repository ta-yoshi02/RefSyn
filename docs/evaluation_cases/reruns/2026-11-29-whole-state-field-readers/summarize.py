# results.jsonl を集計して summary.json と表（標準出力、Markdown）を作る。
# 使い方（このディレクトリで）：python3 summarize.py > table.md
import json, pathlib, statistics
here = pathlib.Path(__file__).resolve().parent
rows = [json.loads(l) for l in open(here / 'results.jsonl')]
METHODS = ['setAt', 'append', 'prepend', 'insert', 'popBack', 'popFront', 'removeAfter', 'concat', 'swapAfter']
summary = {}
for budget in ['a', 'b']:
    for side in ['W', 'WR', 'MOLD']:
        for m in METHODS:
            rs = [r for r in rows if r['budget'] == budget and r['side'] == side and r['method'] == m]
            if not rs: continue
            ok = [r for r in rs if r['success']]
            ms = [r.get('ms') for r in rs if r.get('ms') is not None]
            if side == 'MOLD':
                terms = sorted({' ; '.join(f"{h['name']}: {(h['term'] or '').split('=', 1)[-1].strip()}" for h in r.get('holes', [])) for r in rs})
                statuses = []
            else:
                terms = sorted({' ; '.join(f"{p['problem']}: {p['term']}" for p in r.get('problems', [])) for r in rs})
                statuses = sorted({' ; '.join(f"{p['problem']}: {'/'.join(p['statuses'])}" for p in r.get('problems', [])) for r in rs})
            summary[f'{budget}/{side}/{m}'] = {
                'trials': len(rs), 'success': len(ok),
                'median_ms': round(statistics.median(ms), 1) if ms else None, 'min_ms': round(min(ms), 1) if ms else None, 'max_ms': round(max(ms), 1) if ms else None,
                'median_wall_ms': round(statistics.median(r['wall_ms'] for r in rs), 1),
                'terms': terms, 'statuses': statuses,
                'load1_range': [min(r['load1'] for r in rs), max(r['load1'] for r in rs)],
            }
(here / 'summary.json').write_text(json.dumps(summary, indent=1, ensure_ascii=False))
names = {'a': '(a) 20・2 s', 'b': '(b) 32・15 s'}
print('| メソッド | 予算 | 全状態 W（再帰なし） | 全状態 WR（再帰あり） | MOLD |')
print('| --- | --- | --- | --- | --- |')
for m in METHODS:
    for b in ['a', 'b']:
        cells = []
        for side in ['W', 'WR', 'MOLD']:
            s = summary.get(f'{b}/{side}/{m}')
            cells.append('—' if s is None else f"{s['success']}/{s['trials']}（中央値 {s['median_ms']} ms）")
        print(f"| {m} | {names[b]} | " + ' | '.join(cells) + ' |')
