# Generates run_payload requests for the integration check (reference-generated edits, not Kanon UI recordings).
import json, pathlib
here = pathlib.Path(__file__).resolve().parent
root = here.parents[4]
base = json.loads((root / 'docs/evaluation_cases/reruns/2026-11-13-no-penultimate/ui-request.json').read_text())

def request(method, params, fields, source, demos):
    calls, cases = [], []
    for n, (length, args, ops) in enumerate(demos):
        label = f'call{n + 1}'
        ids = [f'{label}-node{i}' for i in range(length)]
        calls.append({'callLabel': label, 'contextSensitiveID': 'generated', 'receiverObject': ids[0], 'methodName': method,
                      'operations': ops(ids), 'arguments': args, 'argumentTypes': ['Int'] * len(args),
                      'argumentNames': [f'arg{i}' for i in range(len(args))], 'methodParamNames': params,
                      'receiverClassName': 'Node', 'precondGraph': {'nodes': [], 'edges': []}, 'actualGraph': {'nodes': [], 'edges': []}, 'idMapping': {}})
        objects = [{'id': x, 'className': 'Node', 'fields': {**{f: ({'ref': ids[i + 1]} if i + 1 < length else None) for f in fields}, 'val': 10 * i + n}} for i, x in enumerate(ids)]
        cases.append({'callLabel': label, 'contextSensitiveID': 'generated', 'objects': objects,
                      'values': {f'{x}-val': 10 * i + n for i, x in enumerate(ids)}, 'arguments': args})
    instance = {**{f: None for f in fields}, 'val': {'undefined': True}}
    return {'method_calls': calls, 'vis_graph': base['vis_graph'],
            'validation': {'version': 3, 'classes': [{'name': 'Node', 'source': source, 'instance': instance}], 'cases': cases}}

# A: dropBack(k) cuts the list k nodes before its end: the node at index length-k-1 loses its next.
drop_demos = [(length, [k], (lambda length, k: lambda ids: [{'editType': 'deleteEdge', 'from': ids[length - k - 1], 'to': ids[length - k], 'label': 'next'}])(length, k))
              for length, k in [(5, 1), (4, 2), (3, 1), (4, 1), (3, 2), (2, 1)]]
for param in ['k', '__refsynNext', 'Set']:
    src = f'class Node {{\nconstructor(v) {{ this.next = null; this.val = v; }}\ndropBack({param}) {{}}\n}}'
    (here / f'dropBack-{param}-request.json').write_text(json.dumps(request('dropBack', [param], ['next'], src, drop_demos), indent=1))

# B: popBack on class Node { next; alt; val } where alt equals next on every demonstration; both are cut.
pop_demos = [(length, [], (lambda length: lambda ids: [{'editType': 'deleteEdge', 'from': ids[length - 2], 'to': ids[length - 1], 'label': f} for f in ['next', 'alt']])(length))
             for length in [4, 3, 2]]
src = 'class Node {\nconstructor(v) { this.next = null; this.alt = null; this.val = v; }\npopBack() {}\n}'
(here / 'popBack-next-alt-request.json').write_text(json.dumps(request('popBack', [], ['next', 'alt'], src, pop_demos), indent=1))
print('ok')
