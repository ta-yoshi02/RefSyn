#!/usr/bin/env python3
"""
Generate 50 structure-focused benchmarks (N=2, 3, 4) across 5 groups in
docs/evaluation_cases/reruns/2026-12-06-structural-hardness/.

Design rules:
- Pure structural / pointer-rewiring tasks without arithmetic or boolean search
  (except Group 5 bst_setByKey as a 2-branch recursion control).
- Dummy integer values (node initial values and inserted values `v`) are distinct
  large numbers uncorrelated with indices or tree depths so `dec^k` / `leInt` / `loadInt`
  cannot act as positional proxies.
- Binary-tree spines mix empty and non-empty opposite children so `isNull(leftOf)`
  and `isNull(rightOf)` cannot be confused.
- Replays and validates every demonstration against its pre-call state before emitting.
"""

import json
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent
REQ_DIR = OUT_DIR / "requests"


def lit_num(lid: str, v: int) -> dict:
    return {"editType": "addNode", "id": lid, "label": str(v), "isLiteral": True, "type": "number"}


def add_node(nid: str, cls: str) -> dict:
    return {"editType": "addNode", "id": nid, "label": cls, "isLiteral": False}


def add_edge(frm: str, label: str, to: str) -> dict:
    return {"editType": "addEdge", "from": frm, "label": label, "to": to}


def edit_edge(frm: str, label: str, old: str, new: str) -> dict:
    return {"editType": "editEdgeReference", "from": frm, "label": label, "oldTo": old, "newTo": new}


def del_edge(frm: str, label: str, to: str) -> dict:
    return {"editType": "deleteEdge", "from": frm, "label": label, "to": to}


def ret_var(to: str) -> dict:
    return {"editType": "addVariable", "label": "return", "to": to}


def sll_demo(vals, args, ops, other_vals=None):
    ids = [f"n{i}" for i in range(len(vals))]
    objs, values = [], {}
    for i, v in enumerate(vals):
        nxt = {"ref": ids[i + 1]} if i + 1 < len(vals) else None
        objs.append({"id": ids[i], "className": "Node", "fields": {"val": v, "next": nxt}})
        values[f"{ids[i]}-val"] = v
    if other_vals is not None:
        oids = [f"m{i}" for i in range(len(other_vals))]
        for i, v in enumerate(other_vals):
            nxt = {"ref": oids[i + 1]} if i + 1 < len(other_vals) else None
            objs.append({"id": oids[i], "className": "Node", "fields": {"val": v, "next": nxt}})
            values[f"{oids[i]}-val"] = v
    return {"receiver": ids[0], "objects": objs, "values": values, "args": args, "ops": ops}


def dll_demo(vals, args, ops, other_vals=None):
    ids = [f"d{i}" for i in range(len(vals))]
    objs, values = [], {}
    for i, v in enumerate(vals):
        prv = {"ref": ids[i - 1]} if i > 0 else None
        nxt = {"ref": ids[i + 1]} if i + 1 < len(vals) else None
        objs.append({"id": ids[i], "className": "DLNode", "fields": {"val": v, "prev": prv, "next": nxt}})
        values[f"{ids[i]}-val"] = v
    if other_vals is not None:
        oids = [f"e{i}" for i in range(len(other_vals))]
        for i, v in enumerate(other_vals):
            prv = {"ref": oids[i - 1]} if i > 0 else None
            nxt = {"ref": oids[i + 1]} if i + 1 < len(other_vals) else None
            objs.append({"id": oids[i], "className": "DLNode", "fields": {"val": v, "prev": prv, "next": nxt}})
            values[f"{oids[i]}-val"] = v
    return {"receiver": ids[0], "objects": objs, "values": values, "args": args, "ops": ops}


def csll_demo(vals, args, ops):
    ids = [f"c{i}" for i in range(len(vals))]
    objs, values = [], {}
    n = len(vals)
    for i, v in enumerate(vals):
        nxt = {"ref": ids[(i + 1) % n]}
        objs.append({"id": ids[i], "className": "CNode", "fields": {"val": v, "next": nxt}})
        values[f"{ids[i]}-val"] = v
    return {"receiver": ids[0], "objects": objs, "values": values, "args": args, "ops": ops}


def cdll_demo(vals, args, ops):
    ids = [f"cd{i}" for i in range(len(vals))]
    objs, values = [], {}
    n = len(vals)
    for i, v in enumerate(vals):
        prv = {"ref": ids[(i - 1) % n]}
        nxt = {"ref": ids[(i + 1) % n]}
        objs.append({"id": ids[i], "className": "CDLNode", "fields": {"val": v, "prev": prv, "next": nxt}})
        values[f"{ids[i]}-val"] = v
    return {"receiver": ids[0], "objects": objs, "values": values, "args": args, "ops": ops}


def bt_demo(nodes_spec, args, ops, extra_specs=None):
    objs, values = [], {}
    for nid, v, l, r in nodes_spec:
        objs.append({
            "id": nid,
            "className": "TNode",
            "fields": {"val": v, "left": {"ref": l} if l else None, "right": {"ref": r} if r else None},
        })
        values[f"{nid}-val"] = v
    if extra_specs:
        for nid, v, l, r in extra_specs:
            objs.append({
                "id": nid,
                "className": "TNode",
                "fields": {"val": v, "left": {"ref": l} if l else None, "right": {"ref": r} if r else None},
            })
            values[f"{nid}-val"] = v
    return {"receiver": nodes_spec[0][0], "objects": objs, "values": values, "args": args, "ops": ops}


def pt_demo(nodes_spec, args, ops):
    parent_map = {nodes_spec[0][0]: None}
    for nid, _v, l, r in nodes_spec:
        if l:
            assert l not in parent_map, f"duplicate parent for {l}"
            parent_map[l] = nid
        if r:
            assert r not in parent_map, f"duplicate parent for {r}"
            parent_map[r] = nid
    objs, values = [], {}
    for nid, v, l, r in nodes_spec:
        par = parent_map[nid]
        objs.append({
            "id": nid,
            "className": "PTNode",
            "fields": {
                "val": v,
                "left": {"ref": l} if l else None,
                "right": {"ref": r} if r else None,
                "parent": {"ref": par} if par else None,
            },
        })
        values[f"{nid}-val"] = v
    return {"receiver": nodes_spec[0][0], "objects": objs, "values": values, "args": args, "ops": ops}


SLL_CLASS = {"name": "Node", "source": "class Node {}", "instance": {"val": {"undefined": True}, "next": None}}
DLL_CLASS = {"name": "DLNode", "source": "class DLNode {}", "instance": {"val": {"undefined": True}, "prev": None, "next": None}}
CSLL_CLASS = {"name": "CNode", "source": "class CNode {}", "instance": {"val": {"undefined": True}, "next": None}}
CDLL_CLASS = {"name": "CDLNode", "source": "class CDLNode {}", "instance": {"val": {"undefined": True}, "prev": None, "next": None}}
BT_CLASS = {"name": "TNode", "source": "class TNode {}", "instance": {"val": {"undefined": True}, "left": None, "right": None}}
PT_CLASS = {"name": "PTNode", "source": "class PTNode {}", "instance": {"val": {"undefined": True}, "left": None, "right": None, "parent": None}}


def validate_demo_ops(cls_def, demo):
    """Replay edits against pre-call state to catch invalid oldTo / field bugs early."""
    state = {o["id"]: dict(o["fields"]) for o in demo["objects"]}
    lits = dict(demo["values"])
    created = set()
    written = set()

    def val_of(ref_id):
        if ref_id in state:
            return ("ref", ref_id)
        if ref_id in lits:
            return ("lit", lits[ref_id])
        raise AssertionError(f"unknown id {ref_id}")

    def norm_field(v):
        if isinstance(v, dict) and "ref" in v:
            return ("ref", v["ref"])
        if isinstance(v, dict) and v.get("undefined"):
            return ("undef",)
        if v is None:
            return ("null",)
        return ("lit", v)

    for op in demo["ops"]:
        et = op["editType"]
        if et == "addNode":
            nid = op["id"]
            assert nid not in state and nid not in lits, f"duplicate node {nid}"
            if op.get("isLiteral"):
                lits[nid] = int(op["label"])
            else:
                assert op["label"] == cls_def["name"]
                state[nid] = dict(cls_def["instance"])
                created.add(nid)
        elif et == "addEdge":
            frm, lbl, to = op["from"], op["label"], op["to"]
            cur = norm_field(state[frm].get(lbl))
            unwritten_created = frm in created and (frm, lbl) not in written
            assert cur in (("null",), ("undef",)) or unwritten_created, f"addEdge on non-empty {frm}.{lbl}: {cur}"
            v = val_of(to)
            state[frm][lbl] = {"ref": to} if v[0] == "ref" else v[1]
            written.add((frm, lbl))
        elif et == "editEdgeReference":
            frm, lbl, old, new = op["from"], op["label"], op["oldTo"], op["newTo"]
            cur = norm_field(state[frm].get(lbl))
            assert cur == val_of(old), f"editEdge {frm}.{lbl} oldTo={old} != cur={cur}"
            v = val_of(new)
            state[frm][lbl] = {"ref": new} if v[0] == "ref" else v[1]
            written.add((frm, lbl))
        elif et == "deleteEdge":
            frm, lbl, old = op["from"], op["label"], op["to"]
            cur = norm_field(state[frm].get(lbl))
            ov = val_of(old)
            assert ov[0] == "ref" and cur == ov, f"deleteEdge {frm}.{lbl} old={old} != cur={cur}"
            state[frm][lbl] = None
            written.add((frm, lbl))
        elif et == "addVariable":
            assert op["label"] == "return"
            assert op["to"] in state
        else:
            raise AssertionError(f"unknown editType {et}")


def make_request(cls_def, method_name, param_names, demos):
    calls, cases = [], []
    for idx, d in enumerate(demos):
        lbl = f"c{idx}"
        calls.append({
            "callLabel": lbl,
            "contextSensitiveID": "main",
            "receiverObject": d["receiver"],
            "receiverClassName": cls_def["name"],
            "methodName": method_name,
            "methodParamNames": param_names,
            "arguments": d["args"],
            "operations": d["ops"],
        })
        cases.append({
            "callLabel": lbl,
            "contextSensitiveID": "main",
            "objects": d["objects"],
            "values": d["values"],
            "arguments": d["args"],
        })
    return {
        "method_calls": calls,
        "vis_graph": {"nodes": [], "edges": []},
        "validation": {"version": 3, "classes": [cls_def], "cases": cases},
    }


def build_all_methods():
    methods = []

    def add(key, family, cls_def, method_name, params, query_class, expected_kind, demos):
        assert len(demos) == 4, f"{key} must have 4 demos"
        for idx, d in enumerate(demos):
            try:
                validate_demo_ops(cls_def, d)
            except AssertionError as e:
                raise AssertionError(f"{key} demo[{idx}]: {e}") from e
        methods.append({
            "method": key,
            "family": family,
            "class_name": cls_def["name"],
            "method_name": method_name,
            "params": params,
            "query_class": query_class,
            "expected_kind": expected_kind,
            "op_count": len(demos[0]["ops"]),
            "cls_def": cls_def,
            "demos": demos,
        })

    # Shared binary-tree shapes mixing opposite-child presence along spines
    # Left spine depth 0..4, with mixed right children
    bt_l0 = [("t0", 107, None, "r0"), ("r0", 253, None, None)]
    bt_l1 = [("t0", 211, "t1", None), ("t1", 113, None, "r1"), ("r1", 173, None, None)]
    bt_l2 = [("t0", 307, "t1", "r0"), ("t1", 191, "t2", None), ("r0", 419, None, None), ("t2", 131, None, None)]
    bt_l3 = [("t0", 503, "t1", None), ("t1", 331, "t2", "r1"), ("t2", 227, "t3", None), ("r1", 401, None, None), ("t3", 109, None, "r3"), ("r3", 157, None, None)]

    # Right spine depth 0..3, with mixed left children (so isNull(leftOf) != isNull(rightOf))
    bt_r0 = [("t0", 107, "l0", None), ("l0", 53, None, None)]
    bt_r1 = [("t0", 211, None, "t1"), ("t1", 317, "l1", None), ("l1", 263, None, None)]
    bt_r2 = [("t0", 307, "l0", "t1"), ("l0", 181, None, None), ("t1", 409, None, "t2"), ("t2", 521, None, None)]
    bt_r3 = [("t0", 401, None, "t1"), ("t1", 509, "l1", "t2"), ("l1", 443, None, None), ("t2", 613, None, "t3"), ("t3", 719, "l3", None), ("l3", 677, None, None)]

    # =========================================================================
    # Group 1: Binary tree rotations, PTNode, and subtree operations (15)
    # =========================================================================
    add("bt_rotateLeft", "1_btree_struct", BT_CLASS, "rotateLeft", [], "fixed_const", "pass", [
        bt_demo([("t0", 107, None, "t1"), ("t1", 253, "t2", None), ("t2", 181, None, None)], [], [edit_edge("t0", "right", "t1", "t2"), edit_edge("t1", "left", "t2", "t0"), ret_var("t1")]),
        bt_demo([("t0", 211, "t3", "t1"), ("t3", 113, None, None), ("t1", 317, "t2", "t4"), ("t2", 263, None, None), ("t4", 419, None, None)], [], [edit_edge("t0", "right", "t1", "t2"), edit_edge("t1", "left", "t2", "t0"), ret_var("t1")]),
        bt_demo([("t0", 503, "t3", "t1"), ("t3", 251, None, None), ("t1", 809, "t2", "t4"), ("t2", 607, "t5", None), ("t5", 557, None, None), ("t4", 907, None, None)], [], [edit_edge("t0", "right", "t1", "t2"), edit_edge("t1", "left", "t2", "t0"), ret_var("t1")]),
        bt_demo([("t0", 101, None, "t1"), ("t1", 409, "t2", "t4"), ("t2", 229, None, "t5"), ("t5", 331, None, None), ("t4", 811, None, None)], [], [edit_edge("t0", "right", "t1", "t2"), edit_edge("t1", "left", "t2", "t0"), ret_var("t1")]),
    ])

    add("bt_rotateRight", "1_btree_struct", BT_CLASS, "rotateRight", [], "fixed_const", "pass", [
        bt_demo([("t0", 253, "t1", None), ("t1", 107, None, "t2"), ("t2", 181, None, None)], [], [edit_edge("t0", "left", "t1", "t2"), edit_edge("t1", "right", "t2", "t0"), ret_var("t1")]),
        bt_demo([("t0", 317, "t1", "t3"), ("t3", 419, None, None), ("t1", 211, "t4", "t2"), ("t4", 113, None, None), ("t2", 263, None, None)], [], [edit_edge("t0", "left", "t1", "t2"), edit_edge("t1", "right", "t2", "t0"), ret_var("t1")]),
        bt_demo([("t0", 809, "t1", "t3"), ("t3", 907, None, None), ("t1", 503, "t4", "t2"), ("t4", 251, None, None), ("t2", 607, None, "t5"), ("t5", 709, None, None)], [], [edit_edge("t0", "left", "t1", "t2"), edit_edge("t1", "right", "t2", "t0"), ret_var("t1")]),
        bt_demo([("t0", 509, "t1", None), ("t1", 229, "t4", "t2"), ("t4", 101, None, None), ("t2", 331, "t5", None), ("t5", 277, None, None)], [], [edit_edge("t0", "left", "t1", "t2"), edit_edge("t1", "right", "t2", "t0"), ret_var("t1")]),
    ])

    # AVL LR double rotation: z(t0), y=z.left(t1), x=y.right(t2), T2=x.left(t3), T3=x.right(t4)
    # Writes: y.right=T2; z.left=T3; x.left=y; x.right=z; return x
    add("bt_rotateLeftRight", "1_btree_struct", BT_CLASS, "rotateLeftRight", [], "fixed_const", "pass", [
        bt_demo([("t0", 503, "t1", None), ("t1", 201, None, "t2"), ("t2", 353, "t3", "t4"), ("t3", 281, None, None), ("t4", 419, None, None)], [], [
            edit_edge("t1", "right", "t2", "t3"), edit_edge("t0", "left", "t1", "t4"), edit_edge("t2", "left", "t3", "t1"), edit_edge("t2", "right", "t4", "t0"), ret_var("t2"),
        ]),
        bt_demo([("t0", 607, "t1", "t5"), ("t5", 709, None, None), ("t1", 307, "t6", "t2"), ("t6", 151, None, None), ("t2", 457, "t3", "t4"), ("t3", 389, None, None), ("t4", 521, None, None)], [], [
            edit_edge("t1", "right", "t2", "t3"), edit_edge("t0", "left", "t1", "t4"), edit_edge("t2", "left", "t3", "t1"), edit_edge("t2", "right", "t4", "t0"), ret_var("t2"),
        ]),
        bt_demo([("t0", 809, "t1", "t5"), ("t5", 907, None, None), ("t1", 401, None, "t2"), ("t2", 613, "t3", "t4"), ("t3", 509, "t7", None), ("t7", 467, None, None), ("t4", 719, None, None)], [], [
            edit_edge("t1", "right", "t2", "t3"), edit_edge("t0", "left", "t1", "t4"), edit_edge("t2", "left", "t3", "t1"), edit_edge("t2", "right", "t4", "t0"), ret_var("t2"),
        ]),
        bt_demo([("t0", 557, "t1", "t5"), ("t5", 661, None, None), ("t1", 227, "t6", "t2"), ("t6", 109, None, None), ("t2", 379, "t3", "t4"), ("t3", 311, None, None), ("t4", 449, None, "t8"), ("t8", 491, None, None)], [], [
            edit_edge("t1", "right", "t2", "t3"), edit_edge("t0", "left", "t1", "t4"), edit_edge("t2", "left", "t3", "t1"), edit_edge("t2", "right", "t4", "t0"), ret_var("t2"),
        ]),
    ])

    # AVL RL double rotation: z(t0), y=z.right(t1), x=y.left(t2), T2=x.left(t3), T3=x.right(t4)
    # Writes: z.right=T2; y.left=T3; x.left=z; x.right=y; return x
    add("bt_rotateRightLeft", "1_btree_struct", BT_CLASS, "rotateRightLeft", [], "fixed_const", "pass", [
        bt_demo([("t0", 201, None, "t1"), ("t1", 503, "t2", None), ("t2", 353, "t3", "t4"), ("t3", 281, None, None), ("t4", 419, None, None)], [], [
            edit_edge("t0", "right", "t1", "t3"), edit_edge("t1", "left", "t2", "t4"), edit_edge("t2", "left", "t3", "t0"), edit_edge("t2", "right", "t4", "t1"), ret_var("t2"),
        ]),
        bt_demo([("t0", 307, "t5", "t1"), ("t5", 151, None, None), ("t1", 607, "t2", "t6"), ("t6", 709, None, None), ("t2", 457, "t3", "t4"), ("t3", 389, None, None), ("t4", 521, None, None)], [], [
            edit_edge("t0", "right", "t1", "t3"), edit_edge("t1", "left", "t2", "t4"), edit_edge("t2", "left", "t3", "t0"), edit_edge("t2", "right", "t4", "t1"), ret_var("t2"),
        ]),
        bt_demo([("t0", 401, "t5", "t1"), ("t5", 211, None, None), ("t1", 809, "t2", None), ("t2", 613, "t3", "t4"), ("t3", 509, None, "t7"), ("t7", 557, None, None), ("t4", 719, None, None)], [], [
            edit_edge("t0", "right", "t1", "t3"), edit_edge("t1", "left", "t2", "t4"), edit_edge("t2", "left", "t3", "t0"), edit_edge("t2", "right", "t4", "t1"), ret_var("t2"),
        ]),
        bt_demo([("t0", 227, "t5", "t1"), ("t5", 109, None, None), ("t1", 557, "t2", "t6"), ("t6", 661, None, None), ("t2", 379, "t3", "t4"), ("t3", 311, "t8", None), ("t8", 277, None, None), ("t4", 449, None, None)], [], [
            edit_edge("t0", "right", "t1", "t3"), edit_edge("t1", "left", "t2", "t4"), edit_edge("t2", "left", "t3", "t0"), edit_edge("t2", "right", "t4", "t1"), ret_var("t2"),
        ]),
    ])

    # Rotate left at this.left (p = t1, q = t2 = p.right, b = t3 = q.left)
    add("bt_rotateLeftAtLeftChild", "1_btree_struct", BT_CLASS, "rotateLeftAtLeftChild", [], "fixed_const", "pass", [
        bt_demo([("t0", 503, "t1", None), ("t1", 201, None, "t2"), ("t2", 353, "t3", None), ("t3", 281, None, None)], [], [
            edit_edge("t0", "left", "t1", "t2"), edit_edge("t1", "right", "t2", "t3"), edit_edge("t2", "left", "t3", "t1"),
        ]),
        bt_demo([("t0", 607, "t1", "t4"), ("t4", 709, None, None), ("t1", 211, "t5", "t2"), ("t5", 113, None, None), ("t2", 379, "t3", "t6"), ("t3", 311, None, None), ("t6", 449, None, None)], [], [
            edit_edge("t0", "left", "t1", "t2"), edit_edge("t1", "right", "t2", "t3"), edit_edge("t2", "left", "t3", "t1"),
        ]),
        bt_demo([("t0", 809, "t1", "t4"), ("t4", 907, None, None), ("t1", 307, None, "t2"), ("t2", 521, "t3", "t6"), ("t3", 419, "t7", None), ("t7", 367, None, None), ("t6", 613, None, None)], [], [
            edit_edge("t0", "left", "t1", "t2"), edit_edge("t1", "right", "t2", "t3"), edit_edge("t2", "left", "t3", "t1"),
        ]),
        bt_demo([("t0", 557, "t1", None), ("t1", 227, "t5", "t2"), ("t5", 109, None, None), ("t2", 401, "t3", None), ("t3", 317, None, "t7"), ("t7", 359, None, None)], [], [
            edit_edge("t0", "left", "t1", "t2"), edit_edge("t1", "right", "t2", "t3"), edit_edge("t2", "left", "t3", "t1"),
        ]),
    ])

    # Traverse down .left to grandparent gpar of leftmost node (gpar.left = par, par.left = lm, lm.left == null),
    # and rotate left at par (par.right = q, q.left = b).
    add("bt_rotateLeftAtLeftmostParent", "1_btree_struct", BT_CLASS, "rotateLeftAtLeftmostParent", [], "tree_grandparent_rotate", "hard", [
        # depth 0 (gpar = t0, par = t1, lm = t2)
        bt_demo([("t0", 809, "t1", None), ("t1", 401, "t2", "q0"), ("t2", 211, None, None), ("q0", 607, "b0", None), ("b0", 503, None, None)], [], [
            edit_edge("t0", "left", "t1", "q0"), edit_edge("t1", "right", "q0", "b0"), edit_edge("q0", "left", "b0", "t1"),
        ]),
        # depth 1 (gpar = t1, par = t2, lm = t3)
        bt_demo([("t0", 907, "t1", "r0"), ("r0", 953, None, None), ("t1", 709, "t2", None), ("t2", 353, "t3", "q0"), ("t3", 151, None, "r3"), ("r3", 191, None, None), ("q0", 521, "b0", "q1"), ("b0", 419, None, None), ("q1", 613, None, None)], [], [
            edit_edge("t1", "left", "t2", "q0"), edit_edge("t2", "right", "q0", "b0"), edit_edge("q0", "left", "b0", "t2"),
        ]),
        # depth 2 (gpar = t2, par = t3, lm = t4)
        bt_demo([("t0", 991, "t1", None), ("t1", 853, "t2", "r1"), ("r1", 887, None, None), ("t2", 659, "t3", None), ("t3", 317, "t4", "q0"), ("t4", 107, None, None), ("q0", 491, "b0", None), ("b0", 389, None, None)], [], [
            edit_edge("t2", "left", "t3", "q0"), edit_edge("t3", "right", "q0", "b0"), edit_edge("q0", "left", "b0", "t3"),
        ]),
        # depth 3 (gpar = t3, par = t4, lm = t5)
        bt_demo([("t0", 997, "t1", "r0"), ("r0", 999, None, None), ("t1", 881, "t2", None), ("t2", 773, "t3", "r2"), ("r2", 811, None, None), ("t3", 641, "t4", None), ("t4", 307, "t5", "q0"), ("t5", 109, None, None), ("q0", 467, "b0", "q1"), ("b0", 379, None, None), ("q1", 557, None, None)], [], [
            edit_edge("t3", "left", "t4", "q0"), edit_edge("t4", "right", "q0", "b0"), edit_edge("q0", "left", "b0", "t4"),
        ]),
    ])

    # Parent-pointer binary tree: rotateLeft at root (parent == null, b != null in demos)
    add("pt_rotateLeft", "1_btree_struct", PT_CLASS, "rotateLeft", [], "fixed_const", "pass", [
        pt_demo([("t0", 107, None, "t1"), ("t1", 253, "t2", None), ("t2", 181, None, None)], [], [
            edit_edge("t0", "right", "t1", "t2"), edit_edge("t2", "parent", "t1", "t0"), edit_edge("t1", "left", "t2", "t0"), add_edge("t0", "parent", "t1"), del_edge("t1", "parent", "t0"), ret_var("t1"),
        ]),
        pt_demo([("t0", 211, "t3", "t1"), ("t3", 113, None, None), ("t1", 317, "t2", "t4"), ("t2", 263, None, None), ("t4", 419, None, None)], [], [
            edit_edge("t0", "right", "t1", "t2"), edit_edge("t2", "parent", "t1", "t0"), edit_edge("t1", "left", "t2", "t0"), add_edge("t0", "parent", "t1"), del_edge("t1", "parent", "t0"), ret_var("t1"),
        ]),
        pt_demo([("t0", 503, "t3", "t1"), ("t3", 251, None, None), ("t1", 809, "t2", "t4"), ("t2", 607, "t5", None), ("t5", 557, None, None), ("t4", 907, None, None)], [], [
            edit_edge("t0", "right", "t1", "t2"), edit_edge("t2", "parent", "t1", "t0"), edit_edge("t1", "left", "t2", "t0"), add_edge("t0", "parent", "t1"), del_edge("t1", "parent", "t0"), ret_var("t1"),
        ]),
        pt_demo([("t0", 101, None, "t1"), ("t1", 409, "t2", "t4"), ("t2", 229, None, "t5"), ("t5", 331, None, None), ("t4", 811, None, None)], [], [
            edit_edge("t0", "right", "t1", "t2"), edit_edge("t2", "parent", "t1", "t0"), edit_edge("t1", "left", "t2", "t0"), add_edge("t0", "parent", "t1"), del_edge("t1", "parent", "t0"), ret_var("t1"),
        ]),
    ])

    # Parent-pointer binary tree: insertLeftmost(v) -> X.val = v; X.parent = lm; lm.left = X
    add("pt_insertLeftmost", "1_btree_struct", PT_CLASS, "insertLeftmost", ["v"], "tree_leftmost", "pass", [
        pt_demo(bt_l0, [109], [add_node("X", "PTNode"), lit_num("Lv", 109), add_edge("X", "val", "Lv"), add_edge("X", "parent", "t0"), add_edge("t0", "left", "X")]),
        pt_demo(bt_l1, [257], [add_node("X", "PTNode"), lit_num("Lv", 257), add_edge("X", "val", "Lv"), add_edge("X", "parent", "t1"), add_edge("t1", "left", "X")]),
        pt_demo(bt_l2, [421], [add_node("X", "PTNode"), lit_num("Lv", 421), add_edge("X", "val", "Lv"), add_edge("X", "parent", "t2"), add_edge("t2", "left", "X")]),
        pt_demo(bt_l3, [617], [add_node("X", "PTNode"), lit_num("Lv", 617), add_edge("X", "val", "Lv"), add_edge("X", "parent", "t3"), add_edge("t3", "left", "X")]),
    ])

    # Swap children at root (both children non-null in demos)
    add("bt_swapChildren", "1_btree_struct", BT_CLASS, "swapChildren", [], "fixed_const", "pass", [
        bt_demo([("t0", 107, "l0", "r0"), ("l0", 53, None, None), ("r0", 211, None, None)], [], [edit_edge("t0", "left", "l0", "r0"), edit_edge("t0", "right", "r0", "l0")]),
        bt_demo([("t0", 307, "l0", "r0"), ("l0", 191, "l1", None), ("l1", 101, None, None), ("r0", 419, None, "r1"), ("r1", 503, None, None)], [], [edit_edge("t0", "left", "l0", "r0"), edit_edge("t0", "right", "r0", "l0")]),
        bt_demo([("t0", 401, "l0", "r0"), ("l0", 227, None, "l2"), ("l2", 311, None, None), ("r0", 613, "r2", None), ("r2", 521, None, None)], [], [edit_edge("t0", "left", "l0", "r0"), edit_edge("t0", "right", "r0", "l0")]),
        bt_demo([("t0", 709, "l0", "r0"), ("l0", 353, "l1", "l2"), ("l1", 173, None, None), ("l2", 449, None, None), ("r0", 887, None, None)], [], [edit_edge("t0", "left", "l0", "r0"), edit_edge("t0", "right", "r0", "l0")]),
    ])

    # Swap children at leftmost node (lm.left == null, lm.right = r != null in demos)
    add("bt_swapChildrenAtLeftmost", "1_btree_struct", BT_CLASS, "swapChildrenAtLeftmost", [], "tree_leftmost", "pass", [
        bt_demo([("t0", 107, None, "r0"), ("r0", 253, None, None)], [], [add_edge("t0", "left", "r0"), del_edge("t0", "right", "r0")]),
        bt_demo([("t0", 211, "t1", None), ("t1", 113, None, "r1"), ("r1", 173, None, None)], [], [add_edge("t1", "left", "r1"), del_edge("t1", "right", "r1")]),
        bt_demo([("t0", 307, "t1", "r0"), ("r0", 419, None, None), ("t1", 191, "t2", None), ("t2", 131, None, "r2"), ("r2", 157, None, None)], [], [add_edge("t2", "left", "r2"), del_edge("t2", "right", "r2")]),
        bt_demo([("t0", 503, "t1", None), ("t1", 331, "t2", "r1"), ("r1", 401, None, None), ("t2", 227, "t3", None), ("t3", 109, None, "r3"), ("r3", 151, None, None)], [], [add_edge("t3", "left", "r3"), del_edge("t3", "right", "r3")]),
    ])

    # Detach leftmost node (parent of leftmost: par.left = null where par.left.left == null)
    add("bt_detachLeftmost", "1_btree_struct", BT_CLASS, "detachLeftmost", [], "tree_leftmost_parent", "pass", [
        bt_demo([("t0", 211, "t1", None), ("t1", 113, None, None)], [], [del_edge("t0", "left", "t1")]),
        bt_demo([("t0", 307, "t1", "r0"), ("r0", 419, None, None), ("t1", 191, "t2", "r1"), ("r1", 251, None, None), ("t2", 131, None, None)], [], [del_edge("t1", "left", "t2")]),
        bt_demo([("t0", 503, "t1", None), ("t1", 331, "t2", None), ("t2", 227, "t3", "r2"), ("r2", 281, None, None), ("t3", 109, None, None)], [], [del_edge("t2", "left", "t3")]),
        bt_demo([("t0", 709, "t1", "r0"), ("r0", 809, None, None), ("t1", 557, "t2", "r1"), ("r1", 613, None, None), ("t2", 401, "t3", None), ("t3", 253, "t4", None), ("t4", 107, None, None)], [], [del_edge("t3", "left", "t4")]),
    ])

    # Detach rightmost node (parent of rightmost: par.right = null where par.right.right == null)
    add("bt_detachRightmost", "1_btree_struct", BT_CLASS, "detachRightmost", [], "tree_rightmost_parent", "pass", [
        bt_demo([("t0", 211, None, "t1"), ("t1", 317, None, None)], [], [del_edge("t0", "right", "t1")]),
        bt_demo([("t0", 307, "l0", "t1"), ("l0", 181, None, None), ("t1", 409, "l1", "t2"), ("l1", 353, None, None), ("t2", 521, None, None)], [], [del_edge("t1", "right", "t2")]),
        bt_demo([("t0", 401, None, "t1"), ("t1", 509, None, "t2"), ("t2", 613, "l2", "t3"), ("l2", 557, None, None), ("t3", 719, None, None)], [], [del_edge("t2", "right", "t3")]),
        bt_demo([("t0", 107, "l0", "t1"), ("l0", 53, None, None), ("t1", 253, "l1", "t2"), ("l1", 191, None, None), ("t2", 419, None, "t3"), ("t3", 607, "t4", "t5"), ("t4", 521, None, None), ("t5", 809, None, None)], [], [del_edge("t3", "right", "t5")]),
    ])

    # Promote left child L (= this.left, L.right == null): L.right = this.right; this.left = null; this.right = null; return L
    add("bt_promoteLeftChild", "1_btree_struct", BT_CLASS, "promoteLeftChild", [], "fixed_const", "pass", [
        bt_demo([("t0", 307, "t1", "t2"), ("t1", 191, None, None), ("t2", 419, None, None)], [], [
            add_edge("t1", "right", "t2"), del_edge("t0", "left", "t1"), del_edge("t0", "right", "t2"), ret_var("t1"),
        ]),
        bt_demo([("t0", 503, "t1", "t2"), ("t1", 251, "t3", None), ("t3", 107, None, None), ("t2", 709, None, "t4"), ("t4", 809, None, None)], [], [
            add_edge("t1", "right", "t2"), del_edge("t0", "left", "t1"), del_edge("t0", "right", "t2"), ret_var("t1"),
        ]),
        bt_demo([("t0", 401, "t1", "t2"), ("t1", 211, "t3", None), ("t3", 113, "t5", None), ("t5", 53, None, None), ("t2", 613, "t4", None), ("t4", 521, None, None)], [], [
            add_edge("t1", "right", "t2"), del_edge("t0", "left", "t1"), del_edge("t0", "right", "t2"), ret_var("t1"),
        ]),
        bt_demo([("t0", 607, "t1", "t2"), ("t1", 317, None, None), ("t2", 887, "t3", "t4"), ("t3", 773, None, None), ("t4", 991, None, None)], [], [
            add_edge("t1", "right", "t2"), del_edge("t0", "left", "t1"), del_edge("t0", "right", "t2"), ret_var("t1"),
        ]),
    ])

    add("bt_graftLeftmost", "1_btree_struct", BT_CLASS, "graftLeftmost", ["sub"], "tree_leftmost", "pass", [
        bt_demo(bt_l0, [{"ref": "s0"}], [add_edge("t0", "left", "s0")], extra_specs=[("s0", 31, None, None)]),
        bt_demo(bt_l1, [{"ref": "s0"}], [add_edge("t1", "left", "s0")], extra_specs=[("s0", 41, None, "s1"), ("s1", 47, None, None)]),
        bt_demo(bt_l2, [{"ref": "s0"}], [add_edge("t2", "left", "s0")], extra_specs=[("s0", 61, "s1", None), ("s1", 59, None, None)]),
        bt_demo(bt_l3, [{"ref": "s0"}], [add_edge("t3", "left", "s0")], extra_specs=[("s0", 71, None, None)]),
    ])

    add("bt_graftRightmost", "1_btree_struct", BT_CLASS, "graftRightmost", ["sub"], "tree_rightmost", "pass", [
        bt_demo(bt_r0, [{"ref": "s0"}], [add_edge("t0", "right", "s0")], extra_specs=[("s0", 907, None, None)]),
        bt_demo(bt_r1, [{"ref": "s0"}], [add_edge("t1", "right", "s0")], extra_specs=[("s0", 911, "s1", None), ("s1", 901, None, None)]),
        bt_demo(bt_r2, [{"ref": "s0"}], [add_edge("t2", "right", "s0")], extra_specs=[("s0", 929, None, "s1"), ("s1", 941, None, None)]),
        bt_demo(bt_r3, [{"ref": "s0"}], [add_edge("t3", "right", "s0")], extra_specs=[("s0", 977, None, None)]),
    ])

    # =========================================================================
    # Group 2: Swap, move, split "barely possible / impossible" boundary (14)
    # =========================================================================
    add("sll_swapFirstTwo", "2_swap_move_split", SLL_CLASS, "swapFirstTwo", [], "fixed_const", "pass", [
        sll_demo([107, 253, 419], [], [edit_edge("n0", "next", "n1", "n2"), edit_edge("n1", "next", "n2", "n0"), ret_var("n1")]),
        sll_demo([191, 307, 503, 709], [], [edit_edge("n0", "next", "n1", "n2"), edit_edge("n1", "next", "n2", "n0"), ret_var("n1")]),
        sll_demo([113, 227, 353, 467, 613], [], [edit_edge("n0", "next", "n1", "n2"), edit_edge("n1", "next", "n2", "n0"), ret_var("n1")]),
        sll_demo([317, 449, 557, 661], [], [edit_edge("n0", "next", "n1", "n2"), edit_edge("n1", "next", "n2", "n0"), ret_var("n1")]),
    ])

    add("dll_swapFirstTwo", "2_swap_move_split", DLL_CLASS, "swapFirstTwo", [], "fixed_const", "precond_or_pass", [
        dll_demo([107, 253, 419], [], [edit_edge("d0", "next", "d1", "d2"), edit_edge("d2", "prev", "d1", "d0"), del_edge("d1", "prev", "d0"), edit_edge("d1", "next", "d2", "d0"), add_edge("d0", "prev", "d1"), ret_var("d1")]),
        dll_demo([191, 307, 503, 709], [], [edit_edge("d0", "next", "d1", "d2"), edit_edge("d2", "prev", "d1", "d0"), del_edge("d1", "prev", "d0"), edit_edge("d1", "next", "d2", "d0"), add_edge("d0", "prev", "d1"), ret_var("d1")]),
        dll_demo([113, 227, 353, 467, 613], [], [edit_edge("d0", "next", "d1", "d2"), edit_edge("d2", "prev", "d1", "d0"), del_edge("d1", "prev", "d0"), edit_edge("d1", "next", "d2", "d0"), add_edge("d0", "prev", "d1"), ret_var("d1")]),
        dll_demo([317, 449, 557, 661], [], [edit_edge("d0", "next", "d1", "d2"), edit_edge("d2", "prev", "d1", "d0"), del_edge("d1", "prev", "d0"), edit_edge("d1", "next", "d2", "d0"), add_edge("d0", "prev", "d1"), ret_var("d1")]),
    ])

    # Swap nodes at i+1 and i+2 (after node p at index i; p -> a -> b -> c -> ... => p -> b -> a -> c -> ...)
    add("sll_swapAdjacentAfterAt", "2_swap_move_split", SLL_CLASS, "swapAdjacentAfterAt", ["i"], "index", "pass", [
        sll_demo([107, 253, 419, 611, 733], [0], [edit_edge("n0", "next", "n1", "n2"), edit_edge("n1", "next", "n2", "n3"), edit_edge("n2", "next", "n3", "n1")]),
        sll_demo([191, 307, 503, 709, 809, 907], [2], [edit_edge("n2", "next", "n3", "n4"), edit_edge("n3", "next", "n4", "n5"), edit_edge("n4", "next", "n5", "n3")]),
        sll_demo([113, 227, 353, 467, 613], [1], [edit_edge("n1", "next", "n2", "n3"), edit_edge("n2", "next", "n3", "n4"), edit_edge("n3", "next", "n4", "n2")]),
        sll_demo([131, 277, 389, 509, 641, 797, 887], [3], [edit_edge("n3", "next", "n4", "n5"), edit_edge("n4", "next", "n5", "n6"), edit_edge("n5", "next", "n6", "n4")]),
    ])

    # DLL interior adjacent swap of i and i+1 (1 <= i <= len - 3; p <-> a <-> b <-> c => p <-> b <-> a <-> c)
    add("dll_swapAdjacentAt", "2_swap_move_split", DLL_CLASS, "swapAdjacentAt", ["i"], "index_prev", "pass", [
        dll_demo([107, 253, 419, 611, 733], [1], [edit_edge("d0", "next", "d1", "d2"), edit_edge("d2", "prev", "d1", "d0"), edit_edge("d1", "next", "d2", "d3"), edit_edge("d3", "prev", "d2", "d1"), edit_edge("d2", "next", "d3", "d1"), edit_edge("d1", "prev", "d0", "d2")]),
        dll_demo([191, 307, 503, 709, 809, 907], [3], [edit_edge("d2", "next", "d3", "d4"), edit_edge("d4", "prev", "d3", "d2"), edit_edge("d3", "next", "d4", "d5"), edit_edge("d5", "prev", "d4", "d3"), edit_edge("d4", "next", "d5", "d3"), edit_edge("d3", "prev", "d2", "d4")]),
        dll_demo([113, 227, 353, 467, 613], [2], [edit_edge("d1", "next", "d2", "d3"), edit_edge("d3", "prev", "d2", "d1"), edit_edge("d2", "next", "d3", "d4"), edit_edge("d4", "prev", "d3", "d2"), edit_edge("d3", "next", "d4", "d2"), edit_edge("d2", "prev", "d1", "d3")]),
        dll_demo([131, 277, 389, 509, 641, 797, 887], [4], [edit_edge("d3", "next", "d4", "d5"), edit_edge("d5", "prev", "d4", "d3"), edit_edge("d4", "next", "d5", "d6"), edit_edge("d6", "prev", "d5", "d4"), edit_edge("d5", "next", "d6", "d4"), edit_edge("d4", "prev", "d3", "d5")]),
    ])

    # SLL swapAdjacentAt(i) mixing i=0 (2 writes + ret) and i>0 (3 writes, void) -> CORE_REJECT
    add("sll_swapAdjacentAt", "2_swap_move_split", SLL_CLASS, "swapAdjacentAt", ["i"], "boundary_reject", "core_reject", [
        sll_demo([107, 253, 419, 611], [0], [edit_edge("n0", "next", "n1", "n2"), edit_edge("n1", "next", "n2", "n0"), ret_var("n1")]),
        sll_demo([191, 307, 503, 709, 809], [1], [edit_edge("n0", "next", "n1", "n2"), edit_edge("n1", "next", "n2", "n3"), edit_edge("n2", "next", "n3", "n1")]),
        sll_demo([113, 227, 353, 467, 613], [2], [edit_edge("n1", "next", "n2", "n3"), edit_edge("n2", "next", "n3", "n4"), edit_edge("n3", "next", "n4", "n2")]),
        sll_demo([131, 277, 389, 509], [0], [edit_edge("n0", "next", "n1", "n2"), edit_edge("n1", "next", "n2", "n0"), ret_var("n1")]),
    ])

    # Swap val at i and j (i != j only)
    add("sll_swapValAt_ne", "2_swap_move_split", SLL_CLASS, "swapValAt", ["i", "j"], "two_index+read", "pass", [
        sll_demo([107, 253, 419, 611, 733], [1, 3], [edit_edge("n1", "val", "n1-val", "n3-val"), edit_edge("n3", "val", "n3-val", "n1-val")]),
        sll_demo([311, 521, 709, 887], [2, 0], [edit_edge("n2", "val", "n2-val", "n0-val"), edit_edge("n0", "val", "n0-val", "n2-val")]),
        sll_demo([131, 277, 389, 503, 641, 797], [0, 4], [edit_edge("n0", "val", "n0-val", "n4-val"), edit_edge("n4", "val", "n4-val", "n0-val")]),
        sll_demo([211, 353, 467, 577, 683], [3, 1], [edit_edge("n3", "val", "n3-val", "n1-val"), edit_edge("n1", "val", "n1-val", "n3-val")]),
    ])

    # Swap val at i and j mixing i == j (no-op: 0 edits) -> CORE_REJECT
    add("sll_swapValAt_eqMix", "2_swap_move_split", SLL_CLASS, "swapValAt", ["i", "j"], "boundary_reject", "core_reject", [
        sll_demo([107, 253, 419, 611, 733], [1, 3], [edit_edge("n1", "val", "n1-val", "n3-val"), edit_edge("n3", "val", "n3-val", "n1-val")]),
        sll_demo([311, 521, 709, 887], [2, 2], []),
        sll_demo([131, 277, 389, 503, 641, 797], [0, 4], [edit_edge("n0", "val", "n0-val", "n4-val"), edit_edge("n4", "val", "n4-val", "n0-val")]),
        sll_demo([211, 353, 467, 577, 683], [3, 1], [edit_edge("n3", "val", "n3-val", "n1-val"), edit_edge("n1", "val", "n1-val", "n3-val")]),
    ])

    add("dll_swapValAt", "2_swap_move_split", DLL_CLASS, "swapValAt", ["i", "j"], "two_index+read", "pass", [
        dll_demo([107, 253, 419, 611, 733], [1, 3], [edit_edge("d1", "val", "d1-val", "d3-val"), edit_edge("d3", "val", "d3-val", "d1-val")]),
        dll_demo([311, 521, 709, 887], [2, 0], [edit_edge("d2", "val", "d2-val", "d0-val"), edit_edge("d0", "val", "d0-val", "d2-val")]),
        dll_demo([131, 277, 389, 503, 641, 797], [0, 4], [edit_edge("d0", "val", "d0-val", "d4-val"), edit_edge("d4", "val", "d4-val", "d0-val")]),
        dll_demo([211, 353, 467, 577, 683], [3, 1], [edit_edge("d3", "val", "d3-val", "d1-val"), edit_edge("d1", "val", "d1-val", "d3-val")]),
    ])

    # Swap nodes i and j mixing adjacent (j == i + 1 -> 3 writes) and non-adjacent (j > i + 1 -> 4 writes) -> CORE_REJECT
    add("sll_swapNodes", "2_swap_move_split", SLL_CLASS, "swapNodes", ["i", "j"], "boundary_reject", "core_reject", [
        sll_demo([107, 253, 419, 611, 733], [1, 2], [edit_edge("n0", "next", "n1", "n2"), edit_edge("n1", "next", "n2", "n3"), edit_edge("n2", "next", "n3", "n1")]),
        sll_demo([191, 307, 503, 709, 809, 907], [1, 3], [edit_edge("n0", "next", "n1", "n3"), edit_edge("n3", "next", "n4", "n2"), edit_edge("n2", "next", "n3", "n1"), edit_edge("n1", "next", "n2", "n4")]),
        sll_demo([113, 227, 353, 467, 613, 751], [2, 4], [edit_edge("n1", "next", "n2", "n4"), edit_edge("n4", "next", "n5", "n3"), edit_edge("n3", "next", "n4", "n2"), edit_edge("n2", "next", "n3", "n5")]),
        sll_demo([131, 277, 389, 509, 641], [2, 3], [edit_edge("n1", "next", "n2", "n3"), edit_edge("n2", "next", "n3", "n4"), edit_edge("n3", "next", "n4", "n2")]),
    ])

    # Non-adjacent only swapNodes (1 <= i, i + 3 <= j <= len - 2): non-aliasing 2-index pointer swap
    add("sll_swapNodes_nonAdj", "2_swap_move_split", SLL_CLASS, "swapNodes", ["i", "j"], "two_index_swap", "hard", [
        sll_demo([107, 253, 419, 611, 733, 859, 941], [1, 4], [edit_edge("n0", "next", "n1", "n4"), edit_edge("n4", "next", "n5", "n2"), edit_edge("n3", "next", "n4", "n1"), edit_edge("n1", "next", "n2", "n5")]),
        sll_demo([191, 307, 503, 709, 809, 907, 991], [2, 5], [edit_edge("n1", "next", "n2", "n5"), edit_edge("n5", "next", "n6", "n3"), edit_edge("n4", "next", "n5", "n2"), edit_edge("n2", "next", "n3", "n6")]),
        sll_demo([113, 227, 353, 467, 613, 751, 877, 967], [1, 5], [edit_edge("n0", "next", "n1", "n5"), edit_edge("n5", "next", "n6", "n2"), edit_edge("n4", "next", "n5", "n1"), edit_edge("n1", "next", "n2", "n6")]),
        sll_demo([131, 277, 389, 509, 641, 797, 887, 977, 997], [3, 6], [edit_edge("n2", "next", "n3", "n6"), edit_edge("n6", "next", "n7", "n4"), edit_edge("n5", "next", "n6", "n3"), edit_edge("n3", "next", "n4", "n7")]),
    ])

    # DLL moveNodeToFront(i) (2 <= i <= len - 2 so p != d0; i=1 tested in heldout edge!)
    add("dll_moveNodeToFront", "2_swap_move_split", DLL_CLASS, "moveNodeToFront", ["i"], "index_prev", "pass", [
        dll_demo([107, 253, 419, 611, 733], [2], [edit_edge("d1", "next", "d2", "d3"), edit_edge("d3", "prev", "d2", "d1"), del_edge("d2", "prev", "d1"), edit_edge("d2", "next", "d3", "d0"), add_edge("d0", "prev", "d2"), ret_var("d2")]),
        dll_demo([191, 307, 503, 709, 809], [3], [edit_edge("d2", "next", "d3", "d4"), edit_edge("d4", "prev", "d3", "d2"), del_edge("d3", "prev", "d2"), edit_edge("d3", "next", "d4", "d0"), add_edge("d0", "prev", "d3"), ret_var("d3")]),
        dll_demo([113, 227, 353, 467, 613, 751], [4], [edit_edge("d3", "next", "d4", "d5"), edit_edge("d5", "prev", "d4", "d3"), del_edge("d4", "prev", "d3"), edit_edge("d4", "next", "d5", "d0"), add_edge("d0", "prev", "d4"), ret_var("d4")]),
        dll_demo([131, 277, 389, 509, 641, 797, 887], [3], [edit_edge("d2", "next", "d3", "d4"), edit_edge("d4", "prev", "d3", "d2"), del_edge("d3", "prev", "d2"), edit_edge("d3", "next", "d4", "d0"), add_edge("d0", "prev", "d3"), ret_var("d3")]),
    ])

    # DLL moveNodeToTail(i) (1 <= i <= len - 3 so q != tail; i=len-2 tested in heldout edge!)
    add("dll_moveNodeToTail", "2_swap_move_split", DLL_CLASS, "moveNodeToTail", ["i"], "index+tail", "pass", [
        dll_demo([107, 253, 419, 611, 733], [1], [edit_edge("d0", "next", "d1", "d2"), edit_edge("d2", "prev", "d1", "d0"), add_edge("d4", "next", "d1"), edit_edge("d1", "prev", "d0", "d4"), del_edge("d1", "next", "d2")]),
        dll_demo([191, 307, 503, 709, 809, 907], [3], [edit_edge("d2", "next", "d3", "d4"), edit_edge("d4", "prev", "d3", "d2"), add_edge("d5", "next", "d3"), edit_edge("d3", "prev", "d2", "d5"), del_edge("d3", "next", "d4")]),
        dll_demo([113, 227, 353, 467, 613, 751, 877], [2], [edit_edge("d1", "next", "d2", "d3"), edit_edge("d3", "prev", "d2", "d1"), add_edge("d6", "next", "d2"), edit_edge("d2", "prev", "d1", "d6"), del_edge("d2", "next", "d3")]),
        dll_demo([131, 277, 389, 509, 641, 797, 887], [4], [edit_edge("d3", "next", "d4", "d5"), edit_edge("d5", "prev", "d4", "d3"), add_edge("d6", "next", "d4"), edit_edge("d4", "prev", "d3", "d6"), del_edge("d4", "next", "d5")]),
    ])

    add("sll_splitAfterAt", "2_swap_move_split", SLL_CLASS, "splitAfterAt", ["i"], "index", "pass", [
        sll_demo([107, 253, 419, 611], [0], [del_edge("n0", "next", "n1"), ret_var("n1")]),
        sll_demo([191, 307, 503, 709, 809], [2], [del_edge("n2", "next", "n3"), ret_var("n3")]),
        sll_demo([113, 227, 353, 467, 613], [1], [del_edge("n1", "next", "n2"), ret_var("n2")]),
        sll_demo([131, 277, 389, 509, 641, 797], [3], [del_edge("n3", "next", "n4"), ret_var("n4")]),
    ])

    add("dll_splitAfterAt", "2_swap_move_split", DLL_CLASS, "splitAfterAt", ["i"], "index", "pass", [
        dll_demo([107, 253, 419, 611], [0], [del_edge("d0", "next", "d1"), del_edge("d1", "prev", "d0"), ret_var("d1")]),
        dll_demo([191, 307, 503, 709, 809], [2], [del_edge("d2", "next", "d3"), del_edge("d3", "prev", "d2"), ret_var("d3")]),
        dll_demo([113, 227, 353, 467, 613], [1], [del_edge("d1", "next", "d2"), del_edge("d2", "prev", "d1"), ret_var("d2")]),
        dll_demo([131, 277, 389, 509, 641, 797], [3], [del_edge("d3", "next", "d4"), del_edge("d4", "prev", "d3"), ret_var("d4")]),
    ])

    # =========================================================================
    # Group 3: SLL vs DLL asymmetry, circular boundaries, write-order effects (12)
    # =========================================================================
    # Demo-level tail mix: BOTH SLL and DLL reject at operation-graph level!
    add("sll_insertAfterAt_withTail", "3_asymmetry_circular_order", SLL_CLASS, "insertAfterAt", ["i", "v"], "boundary_reject", "core_reject", [
        sll_demo([107, 253, 419, 611], [0, 151], [add_node("X", "Node"), lit_num("L", 151), add_edge("X", "val", "L"), add_edge("X", "next", "n1"), edit_edge("n0", "next", "n1", "X")]),
        sll_demo([191, 307, 503], [2, 353], [add_node("X", "Node"), lit_num("L", 353), add_edge("X", "val", "L"), add_edge("n2", "next", "X")]),
        sll_demo([113, 227, 353, 467, 613], [1, 773], [add_node("X", "Node"), lit_num("L", 773), add_edge("X", "val", "L"), add_edge("X", "next", "n2"), edit_edge("n1", "next", "n2", "X")]),
        sll_demo([131, 277, 389, 509], [3, 911], [add_node("X", "Node"), lit_num("L", 911), add_edge("X", "val", "L"), add_edge("n3", "next", "X")]),
    ])

    add("dll_insertAfterAt_withTail", "3_asymmetry_circular_order", DLL_CLASS, "insertAfterAt", ["i", "v"], "boundary_reject", "core_reject", [
        dll_demo([107, 253, 419, 611], [0, 151], [add_node("X", "DLNode"), lit_num("L", 151), add_edge("X", "val", "L"), add_edge("X", "prev", "d0"), add_edge("X", "next", "d1"), edit_edge("d0", "next", "d1", "X"), edit_edge("d1", "prev", "d0", "X")]),
        dll_demo([191, 307, 503], [2, 353], [add_node("X", "DLNode"), lit_num("L", 353), add_edge("X", "val", "L"), add_edge("X", "prev", "d2"), add_edge("d2", "next", "X")]),
        dll_demo([113, 227, 353, 467, 613], [1, 773], [add_node("X", "DLNode"), lit_num("L", 773), add_edge("X", "val", "L"), add_edge("X", "prev", "d1"), add_edge("X", "next", "d2"), edit_edge("d1", "next", "d2", "X"), edit_edge("d2", "prev", "d1", "X")]),
        dll_demo([131, 277, 389, 509], [3, 911], [add_node("X", "DLNode"), lit_num("L", 911), add_edge("X", "val", "L"), add_edge("X", "prev", "d3"), add_edge("d3", "next", "X")]),
    ])

    # Runtime-level tail asymmetry: interior demos only, tail insertion in held-out edge!
    # SLL passes tail edge (GENERAL); DLL crashes on hole2.prev = created0 (GENERAL_PRECOND).
    add("sll_insertAfterAt_tailEdge", "3_asymmetry_circular_order", SLL_CLASS, "insertAfterAt", ["i", "v"], "index", "pass", [
        sll_demo([107, 253, 419, 611], [0, 151], [add_node("X", "Node"), lit_num("L", 151), add_edge("X", "val", "L"), add_edge("X", "next", "n1"), edit_edge("n0", "next", "n1", "X")]),
        sll_demo([191, 307, 503, 709], [2, 353], [add_node("X", "Node"), lit_num("L", 353), add_edge("X", "val", "L"), add_edge("X", "next", "n3"), edit_edge("n2", "next", "n3", "X")]),
        sll_demo([113, 227, 353, 467, 613], [1, 773], [add_node("X", "Node"), lit_num("L", 773), add_edge("X", "val", "L"), add_edge("X", "next", "n2"), edit_edge("n1", "next", "n2", "X")]),
        sll_demo([131, 277, 389, 509, 641, 797], [3, 911], [add_node("X", "Node"), lit_num("L", 911), add_edge("X", "val", "L"), add_edge("X", "next", "n4"), edit_edge("n3", "next", "n4", "X")]),
    ])

    add("dll_insertAfterAt_tailEdge", "3_asymmetry_circular_order", DLL_CLASS, "insertAfterAt", ["i", "v"], "index", "precond", [
        dll_demo([107, 253, 419, 611], [0, 151], [add_node("X", "DLNode"), lit_num("L", 151), add_edge("X", "val", "L"), add_edge("X", "prev", "d0"), add_edge("X", "next", "d1"), edit_edge("d0", "next", "d1", "X"), edit_edge("d1", "prev", "d0", "X")]),
        dll_demo([191, 307, 503, 709], [2, 353], [add_node("X", "DLNode"), lit_num("L", 353), add_edge("X", "val", "L"), add_edge("X", "prev", "d2"), add_edge("X", "next", "d3"), edit_edge("d2", "next", "d3", "X"), edit_edge("d3", "prev", "d2", "X")]),
        dll_demo([113, 227, 353, 467, 613], [1, 773], [add_node("X", "DLNode"), lit_num("L", 773), add_edge("X", "val", "L"), add_edge("X", "prev", "d1"), add_edge("X", "next", "d2"), edit_edge("d1", "next", "d2", "X"), edit_edge("d2", "prev", "d1", "X")]),
        dll_demo([131, 277, 389, 509, 641, 797], [3, 911], [add_node("X", "DLNode"), lit_num("L", 911), add_edge("X", "val", "L"), add_edge("X", "prev", "d3"), add_edge("X", "next", "d4"), edit_edge("d3", "next", "d4", "X"), edit_edge("d4", "prev", "d3", "X")]),
    ])

    add("dll_removeAt_withBoundary", "3_asymmetry_circular_order", DLL_CLASS, "removeAt", ["i"], "boundary_reject", "core_reject", [
        dll_demo([107, 253, 419, 611], [1], [edit_edge("d0", "next", "d1", "d2"), edit_edge("d2", "prev", "d1", "d0")]),
        dll_demo([191, 307, 503, 709], [3], [del_edge("d2", "next", "d3")]),
        dll_demo([113, 227, 353, 467], [0], [del_edge("d1", "prev", "d0"), ret_var("d1")]),
        dll_demo([131, 277, 389, 509, 641], [2], [edit_edge("d1", "next", "d2", "d3"), edit_edge("d3", "prev", "d2", "d1")]),
    ])

    # Write-order contrast (src/template.rs:73-84): targetFirst (1 rec hole) vs createdFirst (2 rec holes)
    add("sll_insertAfterAt_targetFirst", "3_asymmetry_circular_order", SLL_CLASS, "insertAfterAt", ["i", "v"], "index_1rec", "pass", [
        sll_demo([107, 253, 419, 611], [0, 151], [add_node("X", "Node"), lit_num("L", 151), edit_edge("n0", "next", "n1", "X"), add_edge("X", "next", "n1"), add_edge("X", "val", "L")]),
        sll_demo([191, 307, 503, 709], [2, 353], [add_node("X", "Node"), lit_num("L", 353), edit_edge("n2", "next", "n3", "X"), add_edge("X", "next", "n3"), add_edge("X", "val", "L")]),
        sll_demo([113, 227, 353, 467, 613], [1, 773], [add_node("X", "Node"), lit_num("L", 773), edit_edge("n1", "next", "n2", "X"), add_edge("X", "next", "n2"), add_edge("X", "val", "L")]),
        sll_demo([131, 277, 389, 509, 641, 797], [3, 911], [add_node("X", "Node"), lit_num("L", 911), edit_edge("n3", "next", "n4", "X"), add_edge("X", "next", "n4"), add_edge("X", "val", "L")]),
    ])

    add("sll_insertAfterAt_createdFirst", "3_asymmetry_circular_order", SLL_CLASS, "insertAfterAt", ["i", "v"], "index_2rec", "pass", [
        sll_demo([107, 253, 419, 611], [0, 151], [add_node("X", "Node"), lit_num("L", 151), add_edge("X", "val", "L"), add_edge("X", "next", "n1"), edit_edge("n0", "next", "n1", "X")]),
        sll_demo([191, 307, 503, 709], [2, 353], [add_node("X", "Node"), lit_num("L", 353), add_edge("X", "val", "L"), add_edge("X", "next", "n3"), edit_edge("n2", "next", "n3", "X")]),
        sll_demo([113, 227, 353, 467, 613], [1, 773], [add_node("X", "Node"), lit_num("L", 773), add_edge("X", "val", "L"), add_edge("X", "next", "n2"), edit_edge("n1", "next", "n2", "X")]),
        sll_demo([131, 277, 389, 509, 641, 797], [3, 911], [add_node("X", "Node"), lit_num("L", 911), add_edge("X", "val", "L"), add_edge("X", "next", "n4"), edit_edge("n3", "next", "n4", "X")]),
    ])

    # Circular structures eliminate null boundaries (head i=0 and tail i=len-1 included!)
    add("cdll_insertAfterAt", "3_asymmetry_circular_order", CDLL_CLASS, "insertAfterAt", ["i", "v"], "index", "pass", [
        cdll_demo([107, 253, 419], [2, 151], [add_node("X", "CDLNode"), lit_num("L", 151), add_edge("X", "val", "L"), add_edge("X", "prev", "cd2"), add_edge("X", "next", "cd0"), edit_edge("cd2", "next", "cd0", "X"), edit_edge("cd0", "prev", "cd2", "X")]),
        cdll_demo([191, 307, 503, 709], [0, 353], [add_node("X", "CDLNode"), lit_num("L", 353), add_edge("X", "val", "L"), add_edge("X", "prev", "cd0"), add_edge("X", "next", "cd1"), edit_edge("cd0", "next", "cd1", "X"), edit_edge("cd1", "prev", "cd0", "X")]),
        cdll_demo([113, 227, 353, 467, 613], [1, 773], [add_node("X", "CDLNode"), lit_num("L", 773), add_edge("X", "val", "L"), add_edge("X", "prev", "cd1"), add_edge("X", "next", "cd2"), edit_edge("cd1", "next", "cd2", "X"), edit_edge("cd2", "prev", "cd1", "X")]),
        cdll_demo([131, 277, 389, 509, 641], [3, 911], [add_node("X", "CDLNode"), lit_num("L", 911), add_edge("X", "val", "L"), add_edge("X", "prev", "cd3"), add_edge("X", "next", "cd4"), edit_edge("cd3", "next", "cd4", "X"), edit_edge("cd4", "prev", "cd3", "X")]),
    ])

    add("cdll_insertBeforeAt", "3_asymmetry_circular_order", CDLL_CLASS, "insertBeforeAt", ["i", "v"], "index", "pass", [
        cdll_demo([107, 253, 419, 611], [0, 151], [add_node("X", "CDLNode"), lit_num("L", 151), add_edge("X", "val", "L"), add_edge("X", "prev", "cd3"), add_edge("X", "next", "cd0"), edit_edge("cd3", "next", "cd0", "X"), edit_edge("cd0", "prev", "cd3", "X")]),
        cdll_demo([191, 307, 503, 709, 809], [2, 353], [add_node("X", "CDLNode"), lit_num("L", 353), add_edge("X", "val", "L"), add_edge("X", "prev", "cd1"), add_edge("X", "next", "cd2"), edit_edge("cd1", "next", "cd2", "X"), edit_edge("cd2", "prev", "cd1", "X")]),
        cdll_demo([113, 227, 353], [2, 773], [add_node("X", "CDLNode"), lit_num("L", 773), add_edge("X", "val", "L"), add_edge("X", "prev", "cd1"), add_edge("X", "next", "cd2"), edit_edge("cd1", "next", "cd2", "X"), edit_edge("cd2", "prev", "cd1", "X")]),
        cdll_demo([131, 277, 389, 509, 641, 797], [4, 911], [add_node("X", "CDLNode"), lit_num("L", 911), add_edge("X", "val", "L"), add_edge("X", "prev", "cd3"), add_edge("X", "next", "cd4"), edit_edge("cd3", "next", "cd4", "X"), edit_edge("cd4", "prev", "cd3", "X")]),
    ])

    # cdll_removeAt (void, 1 <= i <= len - 1 including tail i=len-1 wrap-around!)
    add("cdll_removeAt", "3_asymmetry_circular_order", CDLL_CLASS, "removeAt", ["i"], "index", "pass", [
        cdll_demo([107, 253, 419, 611], [2], [edit_edge("cd1", "next", "cd2", "cd3"), edit_edge("cd3", "prev", "cd2", "cd1")]),
        cdll_demo([191, 307, 503, 709], [1], [edit_edge("cd0", "next", "cd1", "cd2"), edit_edge("cd2", "prev", "cd1", "cd0")]),
        cdll_demo([113, 227, 353], [2], [edit_edge("cd1", "next", "cd2", "cd0"), edit_edge("cd0", "prev", "cd2", "cd1")]),
        cdll_demo([131, 277, 389, 509, 641], [4], [edit_edge("cd3", "next", "cd4", "cd0"), edit_edge("cd0", "prev", "cd4", "cd3")]),
    ])

    # cdll_moveNodeToFront(i) (2 <= i <= len - 3 in demos so p!=cd0 and q!=tail; i=1 and i=len-2 tested in heldout edge!)
    add("cdll_moveNodeToFront", "3_asymmetry_circular_order", CDLL_CLASS, "moveNodeToFront", ["i"], "index_prev", "pass", [
        cdll_demo([107, 253, 419, 611, 733], [2], [edit_edge("cd1", "next", "cd2", "cd3"), edit_edge("cd3", "prev", "cd2", "cd1"), edit_edge("cd4", "next", "cd0", "cd2"), edit_edge("cd2", "prev", "cd1", "cd4"), edit_edge("cd2", "next", "cd3", "cd0"), edit_edge("cd0", "prev", "cd4", "cd2"), ret_var("cd2")]),
        cdll_demo([191, 307, 503, 709, 809, 907], [3], [edit_edge("cd2", "next", "cd3", "cd4"), edit_edge("cd4", "prev", "cd3", "cd2"), edit_edge("cd5", "next", "cd0", "cd3"), edit_edge("cd3", "prev", "cd2", "cd5"), edit_edge("cd3", "next", "cd4", "cd0"), edit_edge("cd0", "prev", "cd5", "cd3"), ret_var("cd3")]),
        cdll_demo([113, 227, 353, 467, 613, 751, 877], [2], [edit_edge("cd1", "next", "cd2", "cd3"), edit_edge("cd3", "prev", "cd2", "cd1"), edit_edge("cd6", "next", "cd0", "cd2"), edit_edge("cd2", "prev", "cd1", "cd6"), edit_edge("cd2", "next", "cd3", "cd0"), edit_edge("cd0", "prev", "cd6", "cd2"), ret_var("cd2")]),
        cdll_demo([131, 277, 389, 509, 641, 797, 887], [4], [edit_edge("cd3", "next", "cd4", "cd5"), edit_edge("cd5", "prev", "cd4", "cd3"), edit_edge("cd6", "next", "cd0", "cd4"), edit_edge("cd4", "prev", "cd3", "cd6"), edit_edge("cd4", "next", "cd5", "cd0"), edit_edge("cd0", "prev", "cd6", "cd4"), ret_var("cd4")]),
    ])

    add("csll_insertAfterAt", "3_asymmetry_circular_order", CSLL_CLASS, "insertAfterAt", ["i", "v"], "index", "pass", [
        csll_demo([107, 253, 419], [2, 151], [add_node("X", "CNode"), lit_num("L", 151), add_edge("X", "val", "L"), add_edge("X", "next", "c0"), edit_edge("c2", "next", "c0", "X")]),
        csll_demo([191, 307, 503, 709], [0, 353], [add_node("X", "CNode"), lit_num("L", 353), add_edge("X", "val", "L"), add_edge("X", "next", "c1"), edit_edge("c0", "next", "c1", "X")]),
        csll_demo([113, 227, 353, 467, 613], [1, 773], [add_node("X", "CNode"), lit_num("L", 773), add_edge("X", "val", "L"), add_edge("X", "next", "c2"), edit_edge("c1", "next", "c2", "X")]),
        csll_demo([131, 277, 389, 509, 641], [3, 911], [add_node("X", "CNode"), lit_num("L", 911), add_edge("X", "val", "L"), add_edge("X", "next", "c4"), edit_edge("c3", "next", "c4", "X")]),
    ])

    # =========================================================================
    # Group 4: Two-object reference argument (4)
    # =========================================================================
    add("sll_concat", "4_two_object_arg", SLL_CLASS, "concat", ["other"], "tail", "pass", [
        sll_demo([107, 253], [{"ref": "m0"}], [add_edge("n1", "next", "m0")], other_vals=[419, 611]),
        sll_demo([191], [{"ref": "m0"}], [add_edge("n0", "next", "m0")], other_vals=[307, 503]),
        sll_demo([113, 227, 353], [{"ref": "m0"}], [add_edge("n2", "next", "m0")], other_vals=[467]),
        sll_demo([131, 277, 389, 509], [{"ref": "m0"}], [add_edge("n3", "next", "m0")], other_vals=[641, 797]),
    ])

    add("dll_concat", "4_two_object_arg", DLL_CLASS, "concat", ["other"], "tail", "pass", [
        dll_demo([107, 253], [{"ref": "e0"}], [add_edge("d1", "next", "e0"), add_edge("e0", "prev", "d1")], other_vals=[419, 611]),
        dll_demo([191], [{"ref": "e0"}], [add_edge("d0", "next", "e0"), add_edge("e0", "prev", "d0")], other_vals=[307, 503]),
        dll_demo([113, 227, 353], [{"ref": "e0"}], [add_edge("d2", "next", "e0"), add_edge("e0", "prev", "d2")], other_vals=[467]),
        dll_demo([131, 277, 389, 509], [{"ref": "e0"}], [add_edge("d3", "next", "e0"), add_edge("e0", "prev", "d3")], other_vals=[641, 797]),
    ])

    # other length >= 2 unified, with len(other) > len(this) and len(other) <= len(this) mixed!
    add("sll_spliceAfterAt_ge2", "4_two_object_arg", SLL_CLASS, "spliceAfterAt", ["i", "other"], "index+other_tail", "measure_limit", [
        sll_demo([107, 253, 419], [0, {"ref": "m0"}], [edit_edge("n0", "next", "n1", "m0"), add_edge("m1", "next", "n1")], other_vals=[811, 823]),
        sll_demo([191, 307], [0, {"ref": "m0"}], [edit_edge("n0", "next", "n1", "m0"), add_edge("m3", "next", "n1")], other_vals=[709, 719, 727, 733]),
        sll_demo([113, 227, 353, 467, 613], [2, {"ref": "m0"}], [edit_edge("n2", "next", "n3", "m0"), add_edge("m2", "next", "n3")], other_vals=[907, 911, 919]),
        sll_demo([131, 277, 389, 509, 641], [1, {"ref": "m0"}], [edit_edge("n1", "next", "n2", "m0"), add_edge("m1", "next", "n2")], other_vals=[653, 661]),
    ])

    add("dll_spliceAfterAt_ge2", "4_two_object_arg", DLL_CLASS, "spliceAfterAt", ["i", "other"], "index+other_tail", "measure_limit", [
        dll_demo([107, 253, 419], [0, {"ref": "e0"}], [edit_edge("d0", "next", "d1", "e0"), add_edge("e0", "prev", "d0"), add_edge("e1", "next", "d1"), edit_edge("d1", "prev", "d0", "e1")], other_vals=[811, 823]),
        dll_demo([191, 307], [0, {"ref": "e0"}], [edit_edge("d0", "next", "d1", "e0"), add_edge("e0", "prev", "d0"), add_edge("e3", "next", "d1"), edit_edge("d1", "prev", "d0", "e3")], other_vals=[709, 719, 727, 733]),
        dll_demo([113, 227, 353, 467, 613], [2, {"ref": "e0"}], [edit_edge("d2", "next", "d3", "e0"), add_edge("e0", "prev", "d2"), add_edge("e2", "next", "d3"), edit_edge("d3", "prev", "d2", "e2")], other_vals=[907, 911, 919]),
        dll_demo([131, 277, 389, 509, 641], [1, {"ref": "e0"}], [edit_edge("d1", "next", "d2", "e0"), add_edge("e0", "prev", "d1"), add_edge("e1", "next", "d2"), edit_edge("d2", "prev", "d1", "e1")], other_vals=[653, 661]),
    ])

    # =========================================================================
    # Group 5: Fundamental limitation controls (5)
    # =========================================================================
    add("bst_insertLeaf", "5_fundamental_limits", BT_CLASS, "insertLeaf", ["v"], "write_branch_reject", "core_reject", [
        bt_demo([("t0", 200, "t1", "t2"), ("t1", 100, None, None), ("t2", 300, None, None)], [50], [add_node("X", "TNode"), lit_num("Lv", 50), add_edge("X", "val", "Lv"), add_edge("t1", "left", "X")]),
        bt_demo([("t0", 200, "t1", "t2"), ("t1", 100, None, None), ("t2", 300, None, None)], [350], [add_node("X", "TNode"), lit_num("Lv", 350), add_edge("X", "val", "Lv"), add_edge("t2", "right", "X")]),
        bt_demo([("t0", 400, "t1", "t2"), ("t1", 200, "t3", None), ("t2", 600, None, None), ("t3", 100, None, None)], [250], [add_node("X", "TNode"), lit_num("Lv", 250), add_edge("X", "val", "Lv"), add_edge("t1", "right", "X")]),
        bt_demo([("t0", 500, "t1", "t2"), ("t1", 250, None, None), ("t2", 750, None, None)], [150], [add_node("X", "TNode"), lit_num("Lv", 150), add_edge("X", "val", "Lv"), add_edge("t1", "left", "X")]),
    ])

    add("bst_setByKey", "5_fundamental_limits", BT_CLASS, "setByKey", ["k", "v"], "bst_2way_rec", "hard", [
        bt_demo([("t0", 200, "t1", "t2"), ("t1", 100, "t3", "t4"), ("t2", 300, None, None), ("t3", 50, None, None), ("t4", 150, None, None)], [150, 999], [lit_num("Lv", 999), edit_edge("t4", "val", "t4-val", "Lv")]),
        bt_demo([("t0", 500, "t1", "t2"), ("t1", 250, None, None), ("t2", 750, "t3", "t4"), ("t3", 600, None, None), ("t4", 900, None, None)], [600, 888], [lit_num("Lv", 888), edit_edge("t3", "val", "t3-val", "Lv")]),
        bt_demo([("t0", 400, "t1", "t2"), ("t1", 200, "t3", None), ("t2", 600, None, "t4"), ("t3", 100, None, None), ("t4", 800, None, None)], [100, 777], [lit_num("Lv", 777), edit_edge("t3", "val", "t3-val", "Lv")]),
        bt_demo([("t0", 300, "t1", "t2"), ("t1", 100, None, "t3"), ("t2", 500, "t4", "t5"), ("t3", 200, None, None), ("t4", 400, None, None), ("t5", 700, None, None)], [700, 666], [lit_num("Lv", 666), edit_edge("t5", "val", "t5-val", "Lv")]),
    ])

    add("sll_moveHeadToTail_withLen2", "5_fundamental_limits", SLL_CLASS, "moveHeadToTail", [], "alias_reject", "core_reject", [
        sll_demo([107, 253, 419], [], [add_edge("n2", "next", "n0"), del_edge("n0", "next", "n1"), ret_var("n1")]),
        sll_demo([191, 307], [], [add_edge("n1", "next", "n0"), del_edge("n0", "next", "n1"), ret_var("n1")]),
        sll_demo([113, 227, 353, 467], [], [add_edge("n3", "next", "n0"), del_edge("n0", "next", "n1"), ret_var("n1")]),
        sll_demo([131, 277, 389, 509, 641], [], [add_edge("n4", "next", "n0"), del_edge("n0", "next", "n1"), ret_var("n1")]),
    ])

    add("sll_moveHeadToTail_ge3", "5_fundamental_limits", SLL_CLASS, "moveHeadToTail", [], "tail", "precond", [
        sll_demo([107, 253, 419], [], [add_edge("n2", "next", "n0"), del_edge("n0", "next", "n1"), ret_var("n1")]),
        sll_demo([191, 307, 503, 709], [], [add_edge("n3", "next", "n0"), del_edge("n0", "next", "n1"), ret_var("n1")]),
        sll_demo([113, 227, 353, 467, 613], [], [add_edge("n4", "next", "n0"), del_edge("n0", "next", "n1"), ret_var("n1")]),
        sll_demo([131, 277, 389, 509, 641, 797], [], [add_edge("n5", "next", "n0"), del_edge("n0", "next", "n1"), ret_var("n1")]),
    ])

    add("sll_reverse", "5_fundamental_limits", SLL_CLASS, "reverse", [], "varlen_reject", "core_reject", [
        sll_demo([107, 253], [], [add_edge("n1", "next", "n0"), del_edge("n0", "next", "n1"), ret_var("n1")]),
        sll_demo([191, 307, 503], [], [add_edge("n2", "next", "n1"), edit_edge("n1", "next", "n2", "n0"), del_edge("n0", "next", "n1"), ret_var("n2")]),
        sll_demo([113, 227, 353, 467], [], [add_edge("n3", "next", "n2"), edit_edge("n2", "next", "n3", "n1"), edit_edge("n1", "next", "n2", "n0"), del_edge("n0", "next", "n1"), ret_var("n3")]),
        sll_demo([131, 277, 389, 509, 641], [], [add_edge("n4", "next", "n3"), edit_edge("n3", "next", "n4", "n2"), edit_edge("n2", "next", "n3", "n1"), edit_edge("n1", "next", "n2", "n0"), del_edge("n0", "next", "n1"), ret_var("n4")]),
    ])

    return methods


def main():
    methods = build_all_methods()
    manifest = []
    REQ_DIR.mkdir(parents=True, exist_ok=True)
    for item in methods:
        mdir = REQ_DIR / item["method"]
        mdir.mkdir(parents=True, exist_ok=True)
        for n in (2, 3, 4):
            req = make_request(item["cls_def"], item["method_name"], item["params"], item["demos"][:n])
            (mdir / f"N{n}.json").write_text(json.dumps(req, indent=2), encoding="utf-8")
        manifest.append({
            "method": item["method"],
            "family": item["family"],
            "class_name": item["class_name"],
            "method_name": item["method_name"],
            "params": item["params"],
            "query_class": item["query_class"],
            "expected_kind": item["expected_kind"],
            "op_count": item["op_count"],
        })
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Generated {len(manifest)} structural benchmarks × N=2..4 ({len(manifest)*3} files).")


if __name__ == "__main__":
    main()
