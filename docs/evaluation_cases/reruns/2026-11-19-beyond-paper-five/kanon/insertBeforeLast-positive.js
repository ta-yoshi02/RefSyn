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

let r1 = c(105, c(213, null));
r1.insertBeforeLast(800);
let r2 = c(540, c(633, c(708, c(860, null))));
r2.insertBeforeLast(801);
let r3 = c(1903, c(1027, c(1144, c(1207, c(1391, c(1412, c(1525, null)))))));
r3.insertBeforeLast(802);
