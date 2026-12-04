class Node {
constructor(v) { this.next = null; this.val = v; }
// refsyn: generated helper
popBack_h0() { return ((((__refsynCur, __refsynSteps) => { while (__refsynSteps > 0 && __refsynCur !== null) { __refsynCur = (__refsynCur).next; __refsynSteps -= 1; } return __refsynCur; })(this, ((0 + 1) + 1)) === null)) ? (this) : (((((__refsynCur, __refsynSteps) => { while (__refsynSteps > 0 && __refsynCur !== null) { __refsynCur = (__refsynCur).next; __refsynSteps -= 1; } return __refsynCur; })(this, (((0 + 1) + 1) + 1)) === null)) ? ((this).next) : (((__refsynCur, __refsynSteps) => { while (__refsynSteps > 0 && __refsynCur !== null) { __refsynCur = (__refsynCur).next; __refsynSteps -= 1; } return __refsynCur; })(this, ((0 + 1) + 1)))); }

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
}
let list = new Node(39);
list.next = new Node(27);
list.next.next = new Node(53);
list.next.next.next = new Node(89);
list.popBack();
list.popBack();
list.popBack();
