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

let r1 = d(5, d(-13, null));
r1.dllPopBack();
let r2 = d(-40, d(33, d(8, d(60, null))));
r2.dllPopBack();
let r3 = d(-2, d(27, d(44, d(-7, d(91, d(12, d(-25, null)))))));
r3.dllPopBack();
