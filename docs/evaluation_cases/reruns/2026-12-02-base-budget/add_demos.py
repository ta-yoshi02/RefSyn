# Development step (decided after seeing condition A): adds two insert demonstrations to the 2026-11-18
# added request, with the same generator rules as counterexamples/gen.py.
import json, pathlib
here = pathlib.Path(__file__).resolve().parent
VALS = [14, -8, 23, 0, 31, -5, 17, 42, 9, -12, 26, 3]

def case(label, length, args):
    ids = [f'{label}-node{i}' for i in range(length)]
    objects = [{'id': x, 'className': 'Node', 'fields': {'next': {'ref': ids[i + 1]} if i + 1 < length else None, 'val': VALS[i]}} for i, x in enumerate(ids)]
    return ids, {'callLabel': label, 'contextSensitiveID': 'generated', 'objects': objects, 'values': {f'{x}-val': VALS[i] for i, x in enumerate(ids)}, 'arguments': args}

def ops(ids, args, t):
    i, x = args
    return [{'editType': 'addNode', 'id': t + 'n', 'label': 'Node', 'isLiteral': False},
            {'editType': 'addNode', 'id': t + 'v', 'label': str(x), 'isLiteral': True, 'type': 'number'},
            {'editType': 'addEdge', 'from': t + 'n', 'to': t + 'v', 'label': 'val'},
            {'editType': 'addEdge', 'from': t + 'n', 'to': ids[i + 1], 'label': 'next'},
            {'editType': 'editEdgeReference', 'from': ids[i], 'oldTo': ids[i + 1], 'newTo': t + 'n', 'label': 'next'}]

req = json.loads((here / 'requests/insert-added.json').read_text())
first = req['method_calls'][0]
for label, length, args in [('added2', 5, [3, 15]), ('added3', 8, [6, -21])]:
    ids, c = case(label, length, args)
    call = dict(first)
    call.update(callLabel=label, contextSensitiveID='generated', receiverObject=ids[0], arguments=args,
                operations=ops(ids, args, f'__{label}'), precondGraph={'nodes': [], 'edges': []},
                actualGraph={'nodes': [], 'edges': []}, idMapping={})
    req['method_calls'].append(call)
    req['validation']['cases'].append(c)
(here / 'requests/insert-added2.json').write_text(json.dumps(req, indent=1))
print(len(req['method_calls']), 'calls')
