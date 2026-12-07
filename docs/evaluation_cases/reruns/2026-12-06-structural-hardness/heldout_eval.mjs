#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const HELPERS_JS = `
function mkNode(arr) {
  let h = null;
  for (let i = arr.length - 1; i >= 0; i--) {
    const n = new Node();
    n.val = arr[i];
    n.next = h;
    h = n;
  }
  return h;
}
function arrNode(h, limit = 100) {
  const out = [];
  let c = h, k = 0;
  while (c !== null && c !== undefined) {
    if (++k > limit) throw new Error("cycle or overflow in Node");
    out.push(c.val);
    c = c.next;
  }
  return out;
}
function mkDL(arr) {
  const ns = arr.map(v => { const n = new DLNode(); n.val = v; n.prev = null; n.next = null; return n; });
  for (let i = 0; i < ns.length; i++) {
    if (i > 0) ns[i].prev = ns[i - 1];
    if (i + 1 < ns.length) ns[i].next = ns[i + 1];
  }
  return ns[0] ?? null;
}
function arrDL(h, limit = 100) {
  const fwd = [];
  let c = h, tail = null, k = 0;
  while (c !== null && c !== undefined) {
    if (++k > limit) throw new Error("cycle in DLNode fwd");
    fwd.push(c.val);
    tail = c;
    c = c.next;
  }
  const bwd = [];
  c = tail; k = 0;
  while (c !== null && c !== undefined) {
    if (++k > limit) throw new Error("cycle in DLNode bwd");
    bwd.push(c.val);
    c = c.prev;
  }
  if (JSON.stringify(fwd.slice().reverse()) !== JSON.stringify(bwd)) {
    throw new Error("broken DLNode prev/next: fwd=" + JSON.stringify(fwd) + " bwd=" + JSON.stringify(bwd));
  }
  return fwd;
}
function mkCSLL(arr) {
  const ns = arr.map(v => { const n = new CNode(); n.val = v; n.next = null; return n; });
  for (let i = 0; i < ns.length; i++) ns[i].next = ns[(i + 1) % ns.length];
  return ns[0];
}
function arrCSLL(h, expectedLen) {
  const out = [];
  let c = h;
  for (let i = 0; i < expectedLen; i++) {
    if (!c) throw new Error("broken CSLL null at " + i);
    out.push(c.val);
    c = c.next;
  }
  if (c !== h) throw new Error("CSLL did not close back to head");
  return out;
}
function mkCDLL(arr) {
  const ns = arr.map(v => { const n = new CDLNode(); n.val = v; n.prev = null; n.next = null; return n; });
  const n = ns.length;
  for (let i = 0; i < n; i++) {
    ns[i].next = ns[(i + 1) % n];
    ns[i].prev = ns[(i - 1 + n) % n];
  }
  return ns[0];
}
function arrCDLL(h, expectedLen) {
  const out = [];
  let c = h;
  for (let i = 0; i < expectedLen; i++) {
    if (!c) throw new Error("broken CDLL null at " + i);
    if (c.next.prev !== c) throw new Error("broken CDLL next.prev at " + i);
    out.push(c.val);
    c = c.next;
  }
  if (c !== h) throw new Error("CDLL did not close back to head");
  return out;
}
function mkTree(spec) {
  if (!spec) return null;
  const n = new TNode();
  n.val = spec[0];
  n.left = mkTree(spec[1]);
  n.right = mkTree(spec[2]);
  return n;
}
function arrTree(t, limit = 100) {
  let cnt = 0;
  function ser(x) {
    if (x === null || x === undefined) return null;
    if (++cnt > limit) throw new Error("cycle in TNode");
    return [x.val, ser(x.left), ser(x.right)];
  }
  return ser(t);
}
function mkPTree(spec, par = null) {
  if (!spec) return null;
  const n = new PTNode();
  n.val = spec[0];
  n.parent = par;
  n.left = mkPTree(spec[1], n);
  n.right = mkPTree(spec[2], n);
  return n;
}
function arrPTree(t, limit = 100) {
  let cnt = 0;
  function ser(x, expectedPar) {
    if (x === null || x === undefined) return null;
    if (++cnt > limit) throw new Error("cycle in PTNode");
    if (x.parent !== expectedPar) {
      throw new Error("broken PTNode.parent at val=" + x.val);
    }
    return [x.val, ser(x.left, x), ser(x.right, x)];
  }
  return ser(t, null);
}
function assertEq(a, b) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error("expected " + sb + ", got " + sa);
}
`;

const TESTS = {
  // === Group 1: Binary tree rotations, PTNode, subtree ops ===
  bt_rotateLeft: {
    core: [
      `const t = mkTree([10,[5,null,null],[20,[15,[12,null,null],[18,null,null]],[30,null,null]]]); const nt = t.rotateLeft(); assertEq(arrTree(nt), [20,[10,[5,null,null],[15,[12,null,null],[18,null,null]]],[30,null,null]]);`,
      `const t = mkTree([1,null,[3,[2,null,null],[4,null,null]]]); const nt = t.rotateLeft(); assertEq(arrTree(nt), [3,[1,null,[2,null,null]],[4,null,null]]);`,
    ],
    edge: [
      `const t = mkTree([10,null,[20,null,[30,null,null]]]); const nt = t.rotateLeft(); assertEq(arrTree(nt), [20,[10,null,null],[30,null,null]]);`,
    ],
  },
  bt_rotateRight: {
    core: [
      `const t = mkTree([20,[10,[5,null,null],[15,[12,null,null],[18,null,null]]],[30,null,null]]); const nt = t.rotateRight(); assertEq(arrTree(nt), [10,[5,null,null],[20,[15,[12,null,null],[18,null,null]],[30,null,null]]]);`,
      `const t = mkTree([3,[1,null,[2,null,null]],null]); const nt = t.rotateRight(); assertEq(arrTree(nt), [1,null,[3,[2,null,null],null]]);`,
    ],
    edge: [
      `const t = mkTree([30,[20,[10,null,null],null],null]); const nt = t.rotateRight(); assertEq(arrTree(nt), [20,[10,null,null],[30,null,null]]);`,
    ],
  },
  bt_rotateLeftRight: {
    core: [
      `const t = mkTree([30,[10,[5,null,null],[20,[15,null,null],[25,null,null]]],[40,null,null]]); const nt = t.rotateLeftRight(); assertEq(arrTree(nt), [20,[10,[5,null,null],[15,null,null]],[30,[25,null,null],[40,null,null]]]);`,
      `const t = mkTree([50,[20,null,[35,[28,[26,null,null],null],[42,null,[45,null,null]]]],null]); const nt = t.rotateLeftRight(); assertEq(arrTree(nt), [35,[20,null,[28,[26,null,null],null]],[50,[42,null,[45,null,null]],null]]);`,
    ],
    edge: [
      `const t = mkTree([30,[10,null,[20,null,null]],null]); const nt = t.rotateLeftRight(); assertEq(arrTree(nt), [20,[10,null,null],[30,null,null]]);`,
    ],
  },
  bt_rotateRightLeft: {
    core: [
      `const t = mkTree([10,[5,null,null],[30,[20,[15,null,null],[25,null,null]],[40,null,null]]]); const nt = t.rotateRightLeft(); assertEq(arrTree(nt), [20,[10,[5,null,null],[15,null,null]],[30,[25,null,null],[40,null,null]]]);`,
      `const t = mkTree([10,null,[40,[25,[18,null,[21,null,null]],[32,[29,null,null],null]],null]]); const nt = t.rotateRightLeft(); assertEq(arrTree(nt), [25,[10,null,[18,null,[21,null,null]]],[40,[32,[29,null,null],null],null]]);`,
    ],
    edge: [
      `const t = mkTree([10,null,[30,[20,null,null],null]]); const nt = t.rotateRightLeft(); assertEq(arrTree(nt), [20,[10,null,null],[30,null,null]]);`,
    ],
  },
  bt_rotateLeftAtLeftChild: {
    core: [
      `const t = mkTree([50,[10,[5,null,null],[20,[15,null,null],[30,null,null]]],[70,null,null]]); t.rotateLeftAtLeftChild(); assertEq(arrTree(t), [50,[20,[10,[5,null,null],[15,null,null]],[30,null,null]],[70,null,null]]);`,
      `const t = mkTree([90,[10,null,[30,[20,[18,null,null],null],[40,null,null]]],null]); t.rotateLeftAtLeftChild(); assertEq(arrTree(t), [90,[30,[10,null,[20,[18,null,null],null]],[40,null,null]],null]);`,
    ],
    edge: [
      `const t = mkTree([50,[10,null,[20,null,[30,null,null]]],null]); t.rotateLeftAtLeftChild(); assertEq(arrTree(t), [50,[20,[10,null,null],[30,null,null]],null]);`,
    ],
  },
  bt_rotateLeftAtLeftmostParent: {
    core: [
      `const t = mkTree([90,[70,[50,[10,[5,null,null],[20,[15,null,null],[30,null,null]]],[60,null,null]],[80,null,null]],[100,null,null]]); t.rotateLeftAtLeftmostParent(); assertEq(arrTree(t), [90,[70,[50,[20,[10,[5,null,null],[15,null,null]],[30,null,null]],[60,null,null]],[80,null,null]],[100,null,null]]);`,
      `const t = mkTree([90,[70,[10,[5,null,[7,null,null]],[20,[15,null,null],null]],null],[100,null,null]]); t.rotateLeftAtLeftmostParent(); assertEq(arrTree(t), [90,[70,[20,[10,[5,null,[7,null,null]],[15,null,null]],null],null],[100,null,null]]);`,
    ],
    edge: [
      `const t = mkTree([90,[10,[5,null,null],[20,null,[30,null,null]]],null]); t.rotateLeftAtLeftmostParent(); assertEq(arrTree(t), [90,[20,[10,[5,null,null],null],[30,null,null]],null]);`,
    ],
  },
  pt_rotateLeft: {
    core: [
      `const t = mkPTree([10,[5,null,null],[20,[15,[12,null,null],[18,null,null]],[30,null,null]]]); const nt = t.rotateLeft(); assertEq(arrPTree(nt), [20,[10,[5,null,null],[15,[12,null,null],[18,null,null]]],[30,null,null]]);`,
      `const t = mkPTree([1,null,[3,[2,null,null],[4,null,null]]]); const nt = t.rotateLeft(); assertEq(arrPTree(nt), [3,[1,null,[2,null,null]],[4,null,null]]);`,
    ],
    edge: [
      `const t = mkPTree([10,null,[20,null,[30,null,null]]]); const nt = t.rotateLeft(); assertEq(arrPTree(nt), [20,[10,null,null],[30,null,null]]);`,
    ],
  },
  pt_insertLeftmost: {
    core: [
      `const t = mkPTree([100,[50,[25,null,[30,null,null]],null],[200,null,null]]); t.insertLeftmost(777); assertEq(arrPTree(t), [100,[50,[25,[777,null,null],[30,null,null]],null],[200,null,null]]);`,
      `const t = mkPTree([100,[50,[25,[12,[6,null,null],null],null],[70,null,null]],null]); t.insertLeftmost(888); assertEq(arrPTree(t), [100,[50,[25,[12,[6,[888,null,null],null],null],null],[70,null,null]],null]);`,
    ],
    edge: [
      `const t = mkPTree([10,null,[20,null,null]]); t.insertLeftmost(5); assertEq(arrPTree(t), [10,[5,null,null],[20,null,null]]);`,
    ],
  },
  bt_swapChildren: {
    core: [
      `const t = mkTree([10,[5,[2,null,null],null],[20,null,[30,null,null]]]); t.swapChildren(); assertEq(arrTree(t), [10,[20,null,[30,null,null]],[5,[2,null,null],null]]);`,
      `const t = mkTree([1,[2,[3,null,null],[4,null,null]],[5,null,null]]); t.swapChildren(); assertEq(arrTree(t), [1,[5,null,null],[2,[3,null,null],[4,null,null]]]);`,
    ],
    edge: [
      `const t = mkTree([10,null,[20,null,null]]); t.swapChildren(); assertEq(arrTree(t), [10,[20,null,null],null]);`,
    ],
  },
  bt_swapChildrenAtLeftmost: {
    core: [
      `const t = mkTree([100,[50,[25,[12,null,[18,null,null]],null],[70,null,null]],[200,null,null]]); t.swapChildrenAtLeftmost(); assertEq(arrTree(t), [100,[50,[25,[12,[18,null,null],null],null],[70,null,null]],[200,null,null]]);`,
      `const t = mkTree([100,[50,null,[60,null,null]],null]); t.swapChildrenAtLeftmost(); assertEq(arrTree(t), [100,[50,[60,null,null],null],null]);`,
    ],
    edge: [
      `const t = mkTree([10,null,[20,null,null]]); t.swapChildrenAtLeftmost(); assertEq(arrTree(t), [10,[20,null,null],null]);`,
    ],
  },
  bt_detachLeftmost: {
    core: [
      `const t = mkTree([100,[50,[25,[12,[6,null,null],null],[30,null,null]],null],[200,null,null]]); t.detachLeftmost(); assertEq(arrTree(t), [100,[50,[25,[12,null,null],[30,null,null]],null],[200,null,null]]);`,
      `const t = mkTree([100,[50,[25,null,null],[70,null,null]],[200,null,null]]); t.detachLeftmost(); assertEq(arrTree(t), [100,[50,null,[70,null,null]],[200,null,null]]);`,
    ],
    edge: [
      `const t = mkTree([10,[5,null,null],[20,null,null]]); t.detachLeftmost(); assertEq(arrTree(t), [10,null,[20,null,null]]);`,
    ],
  },
  bt_detachRightmost: {
    core: [
      `const t = mkTree([10,[5,null,null],[20,[15,null,null],[30,null,[40,null,[50,null,null]]]]]); t.detachRightmost(); assertEq(arrTree(t), [10,[5,null,null],[20,[15,null,null],[30,null,[40,null,null]]]]);`,
      `const t = mkTree([10,null,[20,[15,null,null],[30,null,null]]]); t.detachRightmost(); assertEq(arrTree(t), [10,null,[20,[15,null,null],null]]);`,
    ],
    edge: [
      `const t = mkTree([10,[5,null,null],[20,null,null]]); t.detachRightmost(); assertEq(arrTree(t), [10,[5,null,null],null]);`,
    ],
  },
  bt_promoteLeftChild: {
    core: [
      `const t = mkTree([50,[25,[12,null,null],null],[75,[60,null,null],[90,null,null]]]); const nt = t.promoteLeftChild(); assertEq(arrTree(nt), [25,[12,null,null],[75,[60,null,null],[90,null,null]]]); assertEq(t.left, null); assertEq(t.right, null);`,
      `const t = mkTree([10,[5,[2,[1,null,null],null],null],[20,null,null]]); const nt = t.promoteLeftChild(); assertEq(arrTree(nt), [5,[2,[1,null,null],null],[20,null,null]]); assertEq(t.left, null); assertEq(t.right, null);`,
    ],
    edge: [
      `const t = mkTree([10,[5,null,null],null]); const nt = t.promoteLeftChild(); assertEq(arrTree(nt), [5,null,null]);`,
    ],
  },
  bt_graftLeftmost: {
    core: [
      `const t = mkTree([50,[30,[20,[10,[5,null,null],null],[25,null,null]],null],[70,null,null]]); const s = mkTree([1,null,[2,null,null]]); t.graftLeftmost(s); assertEq(arrTree(t), [50,[30,[20,[10,[5,[1,null,[2,null,null]],null],null],[25,null,null]],null],[70,null,null]]);`,
      `const t = mkTree([10,null,[20,null,[30,null,null]]]); const s = mkTree([3,null,null]); t.graftLeftmost(s); assertEq(arrTree(t), [10,[3,null,null],[20,null,[30,null,null]]]);`,
    ],
    edge: [],
  },
  bt_graftRightmost: {
    core: [
      `const t = mkTree([10,[5,null,null],[20,[15,null,null],[30,null,[40,[35,null,null],[50,null,null]]]]]); const s = mkTree([90,[80,null,null],null]); t.graftRightmost(s); assertEq(arrTree(t), [10,[5,null,null],[20,[15,null,null],[30,null,[40,[35,null,null],[50,null,[90,[80,null,null],null]]]]]]);`,
      `const t = mkTree([10,[5,null,null],null]); const s = mkTree([99,null,null]); t.graftRightmost(s); assertEq(arrTree(t), [10,[5,null,null],[99,null,null]]);`,
    ],
    edge: [],
  },

  // === Group 2: Swap, move, split ===
  sll_swapFirstTwo: {
    core: [
      `const h = mkNode([11,22,33,44,55,66]); const nh = h.swapFirstTwo(); assertEq(arrNode(nh), [22,11,33,44,55,66]);`,
      `const h = mkNode([1,2,3]); const nh = h.swapFirstTwo(); assertEq(arrNode(nh), [2,1,3]);`,
    ],
    edge: [
      `const h = mkNode([10,20]); const nh = h.swapFirstTwo(); assertEq(arrNode(nh), [20,10]);`,
    ],
  },
  dll_swapFirstTwo: {
    core: [
      `const h = mkDL([11,22,33,44,55,66]); const nh = h.swapFirstTwo(); assertEq(arrDL(nh), [22,11,33,44,55,66]);`,
      `const h = mkDL([1,2,3]); const nh = h.swapFirstTwo(); assertEq(arrDL(nh), [2,1,3]);`,
    ],
    edge: [
      `const h = mkDL([10,20]); const nh = h.swapFirstTwo(); assertEq(arrDL(nh), [20,10]);`,
    ],
  },
  sll_swapAdjacentAfterAt: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77]); h.swapAdjacentAfterAt(3); assertEq(arrNode(h), [11,22,33,44,66,55,77]);`,
      `const h = mkNode([1,2,3,4,5,6]); h.swapAdjacentAfterAt(0); assertEq(arrNode(h), [1,3,2,4,5,6]);`,
    ],
    edge: [
      `const h = mkNode([10,20,30]); h.swapAdjacentAfterAt(0); assertEq(arrNode(h), [10,30,20]);`,
    ],
  },
  dll_swapAdjacentAt: {
    core: [
      `const h = mkDL([11,22,33,44,55,66,77]); h.swapAdjacentAt(4); assertEq(arrDL(h), [11,22,33,44,66,55,77]);`,
      `const h = mkDL([1,2,3,4,5,6]); h.swapAdjacentAt(1); assertEq(arrDL(h), [1,3,2,4,5,6]);`,
    ],
    edge: [
      `const h = mkDL([10,20,30,40]); h.swapAdjacentAt(1); assertEq(arrDL(h), [10,30,20,40]);`,
    ],
  },
  sll_swapAdjacentAt: {
    core: [
      `const h = mkNode([11,22,33,44,55,66]); const nh = h.swapAdjacentAt(2); assertEq(arrNode(nh), [11,22,44,33,55,66]);`,
    ],
    edge: [
      `const h = mkNode([10,20,30]); const nh = h.swapAdjacentAt(0); assertEq(arrNode(nh), [20,10,30]);`,
    ],
  },
  sll_swapValAt_ne: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77]); h.swapValAt(1, 5); assertEq(arrNode(h), [11,66,33,44,55,22,77]);`,
      `const h = mkNode([10,20,30,40,50,60]); h.swapValAt(4, 0); assertEq(arrNode(h), [50,20,30,40,10,60]);`,
    ],
    edge: [
      `const h = mkNode([10,20]); h.swapValAt(0, 1); assertEq(arrNode(h), [20,10]);`,
    ],
  },
  sll_swapValAt_eqMix: {
    core: [
      `const h = mkNode([11,22,33,44,55,66]); h.swapValAt(1, 4); assertEq(arrNode(h), [11,55,33,44,22,66]);`,
    ],
    edge: [
      `const h = mkNode([10,20,30]); h.swapValAt(1, 1); assertEq(arrNode(h), [10,20,30]);`,
    ],
  },
  dll_swapValAt: {
    core: [
      `const h = mkDL([11,22,33,44,55,66,77]); h.swapValAt(1, 5); assertEq(arrDL(h), [11,66,33,44,55,22,77]);`,
      `const h = mkDL([10,20,30,40,50,60]); h.swapValAt(4, 0); assertEq(arrDL(h), [50,20,30,40,10,60]);`,
    ],
    edge: [
      `const h = mkDL([10,20]); h.swapValAt(0, 1); assertEq(arrDL(h), [20,10]);`,
    ],
  },
  sll_swapNodes: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77]); h.swapNodes(1, 5); assertEq(arrNode(h), [11,66,33,44,55,22,77]);`,
      `const h = mkNode([11,22,33,44,55,66]); h.swapNodes(2, 3); assertEq(arrNode(h), [11,22,44,33,55,66]);`,
    ],
    edge: [],
  },
  sll_swapNodes_nonAdj: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77,88]); h.swapNodes(1, 6); assertEq(arrNode(h), [11,77,33,44,55,66,22,88]);`,
      `const h = mkNode([1,2,3,4,5,6,7,8,9]); h.swapNodes(3, 7); assertEq(arrNode(h), [1,2,3,8,5,6,7,4,9]);`,
    ],
    edge: [
      `const h = mkNode([10,20,30,40,50]); h.swapNodes(1, 3); assertEq(arrNode(h), [10,40,30,20,50]);`,
    ],
  },
  dll_moveNodeToFront: {
    core: [
      `const h = mkDL([11,22,33,44,55,66,77]); const nh = h.moveNodeToFront(4); assertEq(arrDL(nh), [55,11,22,33,44,66,77]);`,
      `const h = mkDL([1,2,3,4,5,6]); const nh = h.moveNodeToFront(2); assertEq(arrDL(nh), [3,1,2,4,5,6]);`,
    ],
    edge: [
      `const h = mkDL([10,20,30,40]); const nh = h.moveNodeToFront(1); assertEq(arrDL(nh), [20,10,30,40]);`,
    ],
  },
  dll_moveNodeToTail: {
    core: [
      `const h = mkDL([11,22,33,44,55,66,77,88]); h.moveNodeToTail(1); assertEq(arrDL(h), [11,33,44,55,66,77,88,22]);`,
      `const h = mkDL([1,2,3,4,5,6,7]); h.moveNodeToTail(4); assertEq(arrDL(h), [1,2,3,4,6,7,5]);`,
    ],
    edge: [
      `const h = mkDL([10,20,30,40]); h.moveNodeToTail(2); assertEq(arrDL(h), [10,20,40,30]);`,
    ],
  },
  sll_splitAfterAt: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77]); const r = h.splitAfterAt(4); assertEq(arrNode(h), [11,22,33,44,55]); assertEq(arrNode(r), [66,77]);`,
      `const h = mkNode([1,2,3,4,5]); const r = h.splitAfterAt(0); assertEq(arrNode(h), [1]); assertEq(arrNode(r), [2,3,4,5]);`,
    ],
    edge: [
      `const h = mkNode([10,20]); const r = h.splitAfterAt(0); assertEq(arrNode(h), [10]); assertEq(arrNode(r), [20]);`,
    ],
  },
  dll_splitAfterAt: {
    core: [
      `const h = mkDL([11,22,33,44,55,66,77]); const r = h.splitAfterAt(4); assertEq(arrDL(h), [11,22,33,44,55]); assertEq(arrDL(r), [66,77]);`,
      `const h = mkDL([1,2,3,4,5]); const r = h.splitAfterAt(0); assertEq(arrDL(h), [1]); assertEq(arrDL(r), [2,3,4,5]);`,
    ],
    edge: [
      `const h = mkDL([10,20]); const r = h.splitAfterAt(0); assertEq(arrDL(h), [10]); assertEq(arrDL(r), [20]);`,
    ],
  },

  // === Group 3: Asymmetry, circular boundaries, write order ===
  sll_insertAfterAt_withTail: {
    core: [
      `const h = mkNode([11,22,33,44,55]); h.insertAfterAt(2, 999); assertEq(arrNode(h), [11,22,33,999,44,55]);`,
    ],
    edge: [
      `const h = mkNode([10,20,30]); h.insertAfterAt(2, 99); assertEq(arrNode(h), [10,20,30,99]);`,
    ],
  },
  dll_insertAfterAt_withTail: {
    core: [
      `const h = mkDL([11,22,33,44,55]); h.insertAfterAt(2, 999); assertEq(arrDL(h), [11,22,33,999,44,55]);`,
    ],
    edge: [
      `const h = mkDL([10,20,30]); h.insertAfterAt(2, 99); assertEq(arrDL(h), [10,20,30,99]);`,
    ],
  },
  sll_insertAfterAt_tailEdge: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77]); h.insertAfterAt(4, 999); assertEq(arrNode(h), [11,22,33,44,55,999,66,77]);`,
      `const h = mkNode([1,2,3,4,5,6]); h.insertAfterAt(0, 777); assertEq(arrNode(h), [1,777,2,3,4,5,6]);`,
    ],
    edge: [
      `const h = mkNode([10,20,30,40]); h.insertAfterAt(3, 99); assertEq(arrNode(h), [10,20,30,40,99]);`,
    ],
  },
  dll_insertAfterAt_tailEdge: {
    core: [
      `const h = mkDL([11,22,33,44,55,66,77]); h.insertAfterAt(4, 999); assertEq(arrDL(h), [11,22,33,44,55,999,66,77]);`,
      `const h = mkDL([1,2,3,4,5,6]); h.insertAfterAt(0, 777); assertEq(arrDL(h), [1,777,2,3,4,5,6]);`,
    ],
    edge: [
      `const h = mkDL([10,20,30,40]); h.insertAfterAt(3, 99); assertEq(arrDL(h), [10,20,30,40,99]);`,
    ],
  },
  dll_removeAt_withBoundary: {
    core: [
      `const h = mkDL([11,22,33,44,55,66]); h.removeAt(2); assertEq(arrDL(h), [11,22,44,55,66]);`,
    ],
    edge: [
      `const h = mkDL([10,20,30]); h.removeAt(2); assertEq(arrDL(h), [10,20]);`,
    ],
  },
  sll_insertAfterAt_targetFirst: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77]); h.insertAfterAt(4, 999); assertEq(arrNode(h), [11,22,33,44,55,999,66,77]);`,
      `const h = mkNode([1,2,3,4,5,6]); h.insertAfterAt(0, 777); assertEq(arrNode(h), [1,777,2,3,4,5,6]);`,
    ],
    edge: [
      `const h = mkNode([10,20]); h.insertAfterAt(0, 15); assertEq(arrNode(h), [10,15,20]);`,
    ],
  },
  sll_insertAfterAt_createdFirst: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77]); h.insertAfterAt(4, 999); assertEq(arrNode(h), [11,22,33,44,55,999,66,77]);`,
      `const h = mkNode([1,2,3,4,5,6]); h.insertAfterAt(0, 777); assertEq(arrNode(h), [1,777,2,3,4,5,6]);`,
    ],
    edge: [
      `const h = mkNode([10,20]); h.insertAfterAt(0, 15); assertEq(arrNode(h), [10,15,20]);`,
    ],
  },
  cdll_insertAfterAt: {
    core: [
      `const h = mkCDLL([11,22,33,44,55,66]); h.insertAfterAt(4, 999); assertEq(arrCDLL(h, 7), [11,22,33,44,55,999,66]);`,
      `const h = mkCDLL([1,2,3,4,5,6,7]); h.insertAfterAt(6, 888); assertEq(arrCDLL(h, 8), [1,2,3,4,5,6,7,888]);`,
    ],
    edge: [
      `const h = mkCDLL([10,20]); h.insertAfterAt(0, 15); assertEq(arrCDLL(h, 3), [10,15,20]);`,
    ],
  },
  cdll_insertBeforeAt: {
    core: [
      `const h = mkCDLL([11,22,33,44,55,66]); h.insertBeforeAt(4, 999); assertEq(arrCDLL(h, 7), [11,22,33,44,999,55,66]);`,
      `const h = mkCDLL([1,2,3,4,5,6]); h.insertBeforeAt(0, 888); assertEq(arrCDLL(h, 7), [1,2,3,4,5,6,888]); assertEq(h.prev.val, 888);`,
    ],
    edge: [
      `const h = mkCDLL([10,20]); h.insertBeforeAt(1, 15); assertEq(arrCDLL(h, 3), [10,15,20]);`,
    ],
  },
  cdll_removeAt: {
    core: [
      `const h = mkCDLL([11,22,33,44,55,66,77]); h.removeAt(5); assertEq(arrCDLL(h, 6), [11,22,33,44,55,77]);`,
      `const h = mkCDLL([1,2,3,4,5,6]); h.removeAt(5); assertEq(arrCDLL(h, 5), [1,2,3,4,5]);`,
    ],
    edge: [
      `const h = mkCDLL([10,20,30]); h.removeAt(1); assertEq(arrCDLL(h, 2), [10,30]);`,
    ],
  },
  cdll_moveNodeToFront: {
    core: [
      `const h = mkCDLL([11,22,33,44,55,66,77]); const nh = h.moveNodeToFront(4); assertEq(arrCDLL(nh, 7), [55,11,22,33,44,66,77]);`,
      `const h = mkCDLL([1,2,3,4,5,6]); const nh = h.moveNodeToFront(2); assertEq(arrCDLL(nh, 6), [3,1,2,4,5,6]);`,
    ],
    edge: [
      `const h = mkCDLL([10,20,30,40]); const nh = h.moveNodeToFront(1); assertEq(arrCDLL(nh, 4), [20,10,30,40]);`,
      `const h = mkCDLL([10,20,30,40]); const nh = h.moveNodeToFront(2); assertEq(arrCDLL(nh, 4), [30,10,20,40]);`,
    ],
  },
  csll_insertAfterAt: {
    core: [
      `const h = mkCSLL([11,22,33,44,55,66]); h.insertAfterAt(4, 999); assertEq(arrCSLL(h, 7), [11,22,33,44,55,999,66]);`,
      `const h = mkCSLL([1,2,3,4,5,6,7]); h.insertAfterAt(6, 888); assertEq(arrCSLL(h, 8), [1,2,3,4,5,6,7,888]);`,
    ],
    edge: [
      `const h = mkCSLL([10]); h.insertAfterAt(0, 20); assertEq(arrCSLL(h, 2), [10,20]);`,
    ],
  },

  // === Group 4: Two-object reference argument ===
  sll_concat: {
    core: [
      `const a = mkNode([1,2,3,4,5,6]); const b = mkNode([7,8,9]); a.concat(b); assertEq(arrNode(a), [1,2,3,4,5,6,7,8,9]);`,
      `const a = mkNode([10,20,30,40]); const b = mkNode([50]); a.concat(b); assertEq(arrNode(a), [10,20,30,40,50]);`,
    ],
    edge: [
      `const a = mkNode([1]); const b = mkNode([2]); a.concat(b); assertEq(arrNode(a), [1,2]);`,
    ],
  },
  dll_concat: {
    core: [
      `const a = mkDL([1,2,3,4,5,6]); const b = mkDL([7,8,9]); a.concat(b); assertEq(arrDL(a), [1,2,3,4,5,6,7,8,9]);`,
      `const a = mkDL([10,20,30,40]); const b = mkDL([50]); a.concat(b); assertEq(arrDL(a), [10,20,30,40,50]);`,
    ],
    edge: [
      `const a = mkDL([1]); const b = mkDL([2]); a.concat(b); assertEq(arrDL(a), [1,2]);`,
    ],
  },
  sll_spliceAfterAt_ge2: {
    core: [
      `const a = mkNode([11,22,33,44,55,66]); const b = mkNode([88,99,111]); a.spliceAfterAt(3, b); assertEq(arrNode(a), [11,22,33,44,88,99,111,55,66]);`,
      `const a = mkNode([1,2]); const b = mkNode([10,20,30,40,50]); a.spliceAfterAt(0, b); assertEq(arrNode(a), [1,10,20,30,40,50,2]);`,
    ],
    edge: [
      `const a = mkNode([10,20,30]); const b = mkNode([15,16]); a.spliceAfterAt(1, b); assertEq(arrNode(a), [10,20,15,16,30]);`,
    ],
  },
  dll_spliceAfterAt_ge2: {
    core: [
      `const a = mkDL([11,22,33,44,55,66]); const b = mkDL([88,99,111]); a.spliceAfterAt(3, b); assertEq(arrDL(a), [11,22,33,44,88,99,111,55,66]);`,
      `const a = mkDL([1,2]); const b = mkDL([10,20,30,40,50]); a.spliceAfterAt(0, b); assertEq(arrDL(a), [1,10,20,30,40,50,2]);`,
    ],
    edge: [
      `const a = mkDL([10,20,30]); const b = mkDL([15,16]); a.spliceAfterAt(1, b); assertEq(arrDL(a), [10,20,15,16,30]);`,
    ],
  },

  // === Group 5: Fundamental limits ===
  bst_insertLeaf: {
    core: [
      `const t = mkTree([50,[25,[12,null,null],[37,null,null]],[75,[60,null,null],null]]); t.insertLeaf(5); assertEq(arrTree(t), [50,[25,[12,[5,null,null],null],[37,null,null]],[75,[60,null,null],null]]);`,
      `const t = mkTree([50,[25,[12,null,null],[37,null,null]],[75,[60,null,null],null]]); t.insertLeaf(90); assertEq(arrTree(t), [50,[25,[12,null,null],[37,null,null]],[75,[60,null,null],[90,null,null]]]);`,
    ],
    edge: [],
  },
  bst_setByKey: {
    core: [
      `const t = mkTree([50,[25,[12,null,null],[37,[30,null,null],[42,null,null]]],[75,[60,null,null],[90,[80,null,null],null]]]); t.setByKey(42, 999); assertEq(arrTree(t), [50,[25,[12,null,null],[37,[30,null,null],[999,null,null]]],[75,[60,null,null],[90,[80,null,null],null]]]);`,
      `const t = mkTree([50,[25,[12,null,null],[37,[30,null,null],[42,null,null]]],[75,[60,null,null],[90,[80,null,null],null]]]); t.setByKey(80, 777); assertEq(arrTree(t), [50,[25,[12,null,null],[37,[30,null,null],[42,null,null]]],[75,[60,null,null],[90,[777,null,null],null]]]);`,
    ],
    edge: [
      `const t = mkTree([10,null,null]); t.setByKey(10, 99); assertEq(arrTree(t), [99,null,null]);`,
    ],
  },
  sll_moveHeadToTail_withLen2: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77]); const nh = h.moveHeadToTail(); assertEq(arrNode(nh), [22,33,44,55,66,77,11]);`,
    ],
    edge: [
      `const h = mkNode([10,20]); const nh = h.moveHeadToTail(); assertEq(arrNode(nh), [20,10]);`,
    ],
  },
  sll_moveHeadToTail_ge3: {
    core: [
      `const h = mkNode([11,22,33,44,55,66,77]); const nh = h.moveHeadToTail(); assertEq(arrNode(nh), [22,33,44,55,66,77,11]);`,
      `const h = mkNode([1,2,3,4,5,6,7,8]); const nh = h.moveHeadToTail(); assertEq(arrNode(nh), [2,3,4,5,6,7,8,1]);`,
    ],
    edge: [
      `const h = mkNode([10,20]); const nh = h.moveHeadToTail(); assertEq(arrNode(nh), [20,10]);`,
    ],
  },
  sll_reverse: {
    core: [
      `const h = mkNode([11,22,33,44,55]); const nh = h.reverse(); assertEq(arrNode(nh), [55,44,33,22,11]);`,
      `const h = mkNode([1,2,3]); const nh = h.reverse(); assertEq(arrNode(nh), [3,2,1]);`,
    ],
    edge: [
      `const h = mkNode([10,20]); const nh = h.reverse(); assertEq(arrNode(nh), [20,10]);`,
    ],
  },
};

const REFERENCE_CLASSES = `
class Node {
  swapFirstTwo() { const b = this.next; this.next = b.next; b.next = this; return b; }
  swapAdjacentAfterAt(i) { let p = this; while (i > 0) { p = p.next; i--; } const a = p.next, b = a.next; p.next = b; a.next = b.next; b.next = a; }
  swapAdjacentAt(i) { if (i === 0) { const b = this.next; this.next = b.next; b.next = this; return b; } let p = this; while (i > 1) { p = p.next; i--; } const a = p.next, b = a.next; p.next = b; a.next = b.next; b.next = a; return this; }
  swapValAt(i, j) { let a = this; while (i > 0) { a = a.next; i--; } let b = this; while (j > 0) { b = b.next; j--; } const t = a.val; a.val = b.val; b.val = t; }
  swapNodes(i, j) {
    let p1 = this; for (let k = 0; k < i - 1; k++) p1 = p1.next;
    let p2 = this; for (let k = 0; k < j - 1; k++) p2 = p2.next;
    const a = p1.next, b = p2.next;
    if (a.next === b) { const bn = b.next; p1.next = b; a.next = bn; b.next = a; }
    else { const an = a.next, bn = b.next; p1.next = b; b.next = an; p2.next = a; a.next = bn; }
  }
  splitAfterAt(i) { let c = this; while (i > 0) { c = c.next; i--; } const r = c.next; c.next = null; return r; }
  insertAfterAt(i, v) { let c = this; while (i > 0) { c = c.next; i--; } const n = new Node(); n.val = v; n.next = c.next; c.next = n; }
  concat(other) { let c = this; while (c.next) c = c.next; c.next = other; }
  spliceAfterAt(i, other) { let c = this; while (i > 0) { c = c.next; i--; } const nxt = c.next; let t = other; while (t.next) t = t.next; t.next = nxt; c.next = other; }
  moveHeadToTail() { const nh = this.next; let c = this; while (c.next) c = c.next; c.next = this; this.next = null; return nh; }
  reverse() { let prev = null, cur = this; while (cur) { const nxt = cur.next; cur.next = prev; prev = cur; cur = nxt; } return prev; }
}
class DLNode {
  swapFirstTwo() { const b = this.next, c = b.next; this.next = c; if (c) c.prev = this; b.prev = null; b.next = this; this.prev = b; return b; }
  swapAdjacentAt(i) { let p = this; while (i > 1) { p = p.next; i--; } const a = p.next, b = a.next, c = b.next; p.next = b; b.prev = p; a.next = c; if (c) c.prev = a; b.next = a; a.prev = b; }
  swapValAt(i, j) { let a = this; while (i > 0) { a = a.next; i--; } let b = this; while (j > 0) { b = b.next; j--; } const t = a.val; a.val = b.val; b.val = t; }
  moveNodeToFront(i) { let p = this; while (i > 1) { p = p.next; i--; } const x = p.next, q = x.next; p.next = q; if (q) q.prev = p; x.prev = null; x.next = this; this.prev = x; return x; }
  moveNodeToTail(i) { let p = this; while (i > 1) { p = p.next; i--; } const x = p.next, q = x.next; let t = this; while (t.next) t = t.next; p.next = q; q.prev = p; t.next = x; x.prev = t; x.next = null; }
  splitAfterAt(i) { let c = this; while (i > 0) { c = c.next; i--; } const r = c.next; c.next = null; if (r) r.prev = null; return r; }
  insertAfterAt(i, v) { let c = this; while (i > 0) { c = c.next; i--; } const n = new DLNode(); n.val = v; n.prev = c; n.next = c.next; if (c.next) c.next.prev = n; c.next = n; }
  removeAt(i) { let p = this; while (i > 1) { p = p.next; i--; } const x = p.next, q = x.next; p.next = q; if (q) q.prev = p; }
  concat(other) { let c = this; while (c.next) c = c.next; c.next = other; other.prev = c; }
  spliceAfterAt(i, other) { let c = this; while (i > 0) { c = c.next; i--; } const nxt = c.next; let t = other; while (t.next) t = t.next; c.next = other; other.prev = c; t.next = nxt; if (nxt) nxt.prev = t; }
}
class CNode {
  insertAfterAt(i, v) { let c = this; while (i > 0) { c = c.next; i--; } const n = new CNode(); n.val = v; n.next = c.next; c.next = n; }
}
class CDLNode {
  insertAfterAt(i, v) { let c = this; while (i > 0) { c = c.next; i--; } const n = new CDLNode(); n.val = v; n.prev = c; n.next = c.next; c.next.prev = n; c.next = n; }
  insertBeforeAt(i, v) { let c = this; while (i > 0) { c = c.next; i--; } const n = new CDLNode(); n.val = v; n.prev = c.prev; n.next = c; c.prev.next = n; c.prev = n; }
  removeAt(i) { let c = this; while (i > 0) { c = c.next; i--; } c.prev.next = c.next; c.next.prev = c.prev; }
  moveNodeToFront(i) { let p = this; while (i > 1) { p = p.next; i--; } const x = p.next, q = x.next, tail = this.prev; p.next = q; q.prev = p; tail.next = x; x.prev = tail; x.next = this; this.prev = x; return x; }
}
class TNode {
  rotateLeft() { const r = this.right; this.right = r.left; r.left = this; return r; }
  rotateRight() { const l = this.left; this.left = l.right; l.right = this; return l; }
  rotateLeftRight() { const y = this.left, x = y.right; y.right = x.left; this.left = x.right; x.left = y; x.right = this; return x; }
  rotateRightLeft() { const y = this.right, x = y.left; this.right = x.left; y.left = x.right; x.left = this; x.right = y; return x; }
  rotateLeftAtLeftChild() { const p = this.left, q = p.right; p.right = q.left; q.left = p; this.left = q; }
  rotateLeftAtLeftmostParent() { let g = this; while (g.left.left.left) g = g.left; const p = g.left, q = p.right; g.left = q; p.right = q.left; q.left = p; }
  swapChildren() { const l = this.left; this.left = this.right; this.right = l; }
  swapChildrenAtLeftmost() { let c = this; while (c.left) c = c.left; c.left = c.right; c.right = null; }
  detachLeftmost() { let p = this; while (p.left.left) p = p.left; p.left = null; }
  detachRightmost() { let p = this; while (p.right.right) p = p.right; p.right = null; }
  promoteLeftChild() { const l = this.left; l.right = this.right; this.left = null; this.right = null; return l; }
  graftLeftmost(sub) { let c = this; while (c.left) c = c.left; c.left = sub; }
  graftRightmost(sub) { let c = this; while (c.right) c = c.right; c.right = sub; }
  insertLeaf(v) { let c = this; while (true) { if (v <= c.val) { if (!c.left) { const n = new TNode(); n.val = v; n.left = null; n.right = null; c.left = n; break; } c = c.left; } else { if (!c.right) { const n = new TNode(); n.val = v; n.left = null; n.right = null; c.right = n; break; } c = c.right; } } }
  setByKey(k, v) { let c = this; while (c && c.val !== k) c = (k <= c.val) ? c.left : c.right; c.val = v; }
}
class PTNode {
  rotateLeft() { const r = this.right, b = r.left; this.right = b; if (b) b.parent = this; r.left = this; this.parent = r; r.parent = null; return r; }
  insertLeftmost(v) { let c = this; while (c.left) c = c.left; const n = new PTNode(); n.val = v; n.left = null; n.right = null; n.parent = c; c.left = n; }
}
`;

function evalTests(classSrc, spec) {
  let corePassed = 0, edgePassed = 0;
  const errors = [];
  const runList = (list, kind) => {
    let ok = 0;
    for (let i = 0; i < list.length; i++) {
      const code = `${classSrc}\n${HELPERS_JS}\n(() => {\n${list[i]}\n})();`;
      try {
        vm.runInNewContext(code, {}, { timeout: 500 });
        ok += 1;
      } catch (e) {
        errors.push(`${kind}[${i}]: ${String(e && e.message ? e.message : e)}`);
      }
    }
    return ok;
  };
  corePassed = runList(spec.core, "core");
  edgePassed = runList(spec.edge, "edge");
  return {
    core_passed: corePassed,
    core_total: spec.core.length,
    edge_passed: edgePassed,
    edge_total: spec.edge.length,
    errors,
  };
}

if (process.argv.includes("--self-test")) {
  const manifestPath = path.join(path.dirname(new URL(import.meta.url).pathname), "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  let failed = 0;
  for (const m of manifest) {
    const spec = TESTS[m.method];
    if (!spec) {
      console.error(`MISSING TEST SPEC: ${m.method}`);
      failed += 1;
      continue;
    }
    const res = evalTests(REFERENCE_CLASSES, spec);
    if (res.core_passed !== res.core_total || res.edge_passed !== res.edge_total) {
      console.error(`SELF-TEST FAILED for ${m.method}:`, res);
      failed += 1;
    }
  }
  if (failed > 0) process.exit(1);
  console.log(`Self-test PASSED for all ${manifest.length} structural methods.`);
  process.exit(0);
}

const payload = JSON.parse(fs.readFileSync(0, "utf8"));
const spec = TESTS[payload.method];
if (!spec) {
  console.error(`Unknown method key: ${payload.method}`);
  process.exit(2);
}
const classSrc = `class ${payload.className} {\n${payload.composedMethod}\n${(payload.helpers || []).join("\n")}\n}`;
const result = evalTests(classSrc, spec);
process.stdout.write(JSON.stringify(result));
