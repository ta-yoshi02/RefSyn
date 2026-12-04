class Node {
  constructor() { this.next = null; this.val = 0; }
  remove(node) {
    }
}

function c(v, next) {
    const n = new Node();
    n.val = v;
    n.next = next;
    return n;
}

let r1 = c(105, c(213, c(371, null)));
r1.remove(r1.next);
let r2 = c(540, c(633, c(708, c(860, c(1903, null)))));
r2.remove(r2.next.next);
let r3 = c(1903, c(1027, c(1144, c(1207, c(1391, c(1412, c(1525, c(1638, null))))))));
r3.remove(r3.next.next.next.next.next);
