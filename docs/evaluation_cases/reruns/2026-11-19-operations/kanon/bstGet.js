class BNode {
  constructor() { this.left = null; this.right = null; this.val = 0; }
  bstGet(k) {
    }
}

function t(v, left, right) {
    const n = new BNode();
    n.val = v;
    n.left = left;
    n.right = right;
    return n;
}

let r1 = t(540, null, null);
r1.bstGet(540);
let r2 = t(540, t(371, t(213, null, null), t(419, null, null)), t(708, null, null));
r2.bstGet(213);
let r3 = t(633, t(419, null, null), t(1144, t(860, t(708, null, null), null), t(1525, null, null)));
r3.bstGet(860);
let r4 = t(1027, t(419, t(213, null, null), t(860, t(708, t(633, null, null), null), null)), t(1525, null, t(1903, null, null)));
r4.bstGet(633);
