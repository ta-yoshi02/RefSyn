class Node {
    constructor() {
        this.next = null;
    }

    insertBeforeLast(x) {
    }
}

function c(v, next) {
    const n = new Node();
    n.val = v;
    n.next = next;
    return n;
}

let r1 = c(5, c(-13, null));
r1.insertBeforeLast(800);
let r2 = c(-40, c(33, c(8, c(60, null))));
r2.insertBeforeLast(801);
let r3 = c(-2, c(27, c(44, c(-7, c(91, c(12, c(-25, null)))))));
r3.insertBeforeLast(802);
