# Writes programs.md: the adopted helpers and method of every case under both factors.
import json, pathlib
here = pathlib.Path(__file__).resolve().parent
out = ['# 合成結果（主結果、`python3 render.py` で生成）', '']
for factor in ('3', '1'):
    out += [f'## factor {factor}', '']
    for r in json.loads((here / f'runs/factor{factor}/results.json').read_text()):
        out.append(f"### {r['case']}（{r.get('heldout') or r.get('validation')}）")
        out.append('')
        comp = here / f"runs/factor{factor}/{r['case']}/composed.js"
        if comp.exists():
            out += ['```js', comp.read_text().strip(), '```']
        else:
            for h in r['holes']:
                out.append(f"- {h['name']}: {'`' + h['term'] + '`' if h['term'] else h['error']}（{h['ms']} ms）")
        out.append('')
(here / 'programs.md').write_text('\n'.join(out))
