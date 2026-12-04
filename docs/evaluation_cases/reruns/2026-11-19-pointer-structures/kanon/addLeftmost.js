class TNode {
    constructor() {
        this.left = null;
        this.right = null;
    }

    addLeftmost(x) {
    }
}

function t(v, left, right) {
    const n = new TNode();
    n.val = v;
    n.left = left;
    n.right = right;
    return n;
}

let r1 = t(105, null, t(213, null, t(371, null, null)));
r1.addLeftmost(500);
let r2 = t(419, t(540, null, null), null);
r2.addLeftmost(501);
let r3 = t(633, t(708, t(860, null, null), null), t(927, null, null));
r3.addLeftmost(502);
let r4 = t(1027, t(1144, t(1207, t(1391, t(1412, null, null), null), t(1525, null, null)), null), null);
r4.addLeftmost(503);
