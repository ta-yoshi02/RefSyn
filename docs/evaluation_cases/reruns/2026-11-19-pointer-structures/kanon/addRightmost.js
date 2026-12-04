class TNode {
    constructor() {
        this.left = null;
        this.right = null;
    }

    addRightmost(x) {
    }
}

function t(v, left, right) {
    const n = new TNode();
    n.val = v;
    n.left = left;
    n.right = right;
    return n;
}

let r1 = t(105, t(213, t(371, null, null), null), null);
r1.addRightmost(600);
let r2 = t(419, null, t(540, null, null));
r2.addRightmost(601);
let r3 = t(633, t(708, null, null), t(860, null, t(927, null, null)));
r3.addRightmost(602);
let r4 = t(1027, null, t(1144, null, t(1207, t(1391, null, null), t(1412, null, t(1525, null, null)))));
r4.addRightmost(603);
