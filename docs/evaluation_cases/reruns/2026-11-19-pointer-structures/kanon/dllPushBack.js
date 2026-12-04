class DNode {
    constructor() {
        this.next = null;
        this.prev = null;
    }

    dllPushBack(x) {
    }
}

function d(v, next) {
    const n = new DNode();
    n.val = v;
    n.next = next;
    if (next !== null) next.prev = n;
    return n;
}

let r1 = d(105, null);
r1.dllPushBack(300);
let r2 = d(213, d(371, null));
r2.dllPushBack(301);
let r3 = d(419, d(540, d(633, d(708, null))));
r3.dllPushBack(302);
let r4 = d(860, d(927, d(1027, d(1144, d(1207, d(1391, d(1412, null)))))));
r4.dllPushBack(303);
