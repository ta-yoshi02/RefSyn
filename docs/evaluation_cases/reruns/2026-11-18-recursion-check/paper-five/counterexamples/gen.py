# Development run (chosen after seeing the failures): adds generated demonstrations to each Kanon
# recording. They are reference-generated edit lists, not Kanon UI recordings.
import json, pathlib
here = pathlib.Path(__file__).resolve().parent
root = here.parents[5]
VALS = [14, -8, 23, 0, 31, -5, 17, 42, 9, -12, 26, 3]

def case(label, length, args):
    ids = [f'{label}-node{i}' for i in range(length)]
    objects = [{'id': x, 'className': 'Node', 'fields': {'next': {'ref': ids[i + 1]} if i + 1 < length else None, 'val': VALS[i]}} for i, x in enumerate(ids)]
    return ids, {'callLabel': label, 'contextSensitiveID': 'generated', 'objects': objects, 'values': {f'{x}-val': VALS[i] for i, x in enumerate(ids)}, 'arguments': args}

def ops(method, ids, args, t):
    if method == 'setAt':
        a, b = args
        return [{'editType': 'addNode', 'id': t + 'a', 'label': str(b), 'isLiteral': True, 'type': 'number'},
                {'editType': 'editEdgeReference', 'from': ids[a], 'oldTo': ids[a] + '-val', 'newTo': t + 'a', 'label': 'val'}]
    if method == 'insert':
        i, x = args
        return [{'editType': 'addNode', 'id': t + 'n', 'label': 'Node', 'isLiteral': False},
                {'editType': 'addNode', 'id': t + 'v', 'label': str(x), 'isLiteral': True, 'type': 'number'},
                {'editType': 'addEdge', 'from': t + 'n', 'to': t + 'v', 'label': 'val'},
                {'editType': 'addEdge', 'from': t + 'n', 'to': ids[i + 1], 'label': 'next'},
                {'editType': 'editEdgeReference', 'from': ids[i], 'oldTo': ids[i + 1], 'newTo': t + 'n', 'label': 'next'}]
    if method == 'append':
        (x,) = args
        return [{'editType': 'addNode', 'id': t + 'n', 'label': 'Node', 'isLiteral': False},
                {'editType': 'addNode', 'id': t + 'v', 'label': str(x), 'isLiteral': True, 'type': 'number'},
                {'editType': 'addEdge', 'from': t + 'n', 'to': t + 'v', 'label': 'val'},
                {'editType': 'addEdge', 'from': ids[-1], 'to': t + 'n', 'label': 'next'}]
    if method == 'popBack':
        return [{'editType': 'deleteEdge', 'from': ids[-2], 'to': ids[-1], 'label': 'next'}]

# (length, args) of the added demonstrations, per the plan: append length 1; popBack lengths 2 and 5;
# setAt index 1 and an index above the recorded ones; insert an index of 3 or more.
added = {
    'append': [(1, [7])],
    'popBack': [(2, []), (5, [])],
    'setAt': [(4, [1, 11]), (7, [6, -3])],
    'insert': [(6, [4, 12])],
}
for method, extra in added.items():
    req = json.loads((root / 'tests/recordings' / method / 'request.json').read_text())
    first = req['method_calls'][0]
    for n, (length, args) in enumerate(extra):
        label = f'added{n + 1}'
        ids, c = case(label, length, args)
        call = {k: v for k, v in first.items()}
        call.update(callLabel=label, contextSensitiveID='generated', receiverObject=ids[0], arguments=args,
                    operations=ops(method, ids, args, f'__{label}'), precondGraph={'nodes': [], 'edges': []},
                    actualGraph={'nodes': [], 'edges': []}, idMapping={})
        req['method_calls'].append(call)
        req['validation']['cases'].append(c)
    (here / f'{method}-request.json').write_text(json.dumps(req, indent=1))
print('ok')
