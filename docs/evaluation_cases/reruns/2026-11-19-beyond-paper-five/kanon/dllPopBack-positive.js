class DNode {
    constructor() {
        this.next = null;
        this.prev = null;
    }

    dllPopBack() {
    }
}

function d(v, next) {
    const n = new DNode();
    n.val = v;
    n.next = next;
    if (next !== null) next.prev = n;
    return n;
}

let r1 = d(105, d(213, null));
r1.dllPopBack();
let r2 = d(540, d(633, d(708, d(860, null))));
r2.dllPopBack();
let r3 = d(1903, d(1027, d(1144, d(1207, d(1391, d(1412, d(1525, null)))))));
r3.dllPopBack();
