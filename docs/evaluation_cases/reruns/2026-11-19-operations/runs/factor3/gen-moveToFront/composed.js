moveToFront_h0(i) { return ((__refsynCur, __refsynSteps) => { while (__refsynSteps > 0 && __refsynCur !== null) { __refsynCur = (__refsynCur).next; __refsynSteps -= 1; } return __refsynCur; })(this, (i - 1)); }
moveToFront_h1(i, hole0) { return ((__refsynCur, __refsynSteps) => { while (__refsynSteps > 0 && __refsynCur !== null) { __refsynCur = (__refsynCur).next; __refsynSteps -= 1; } return __refsynCur; })(this, (i + 1)); }
moveToFront_h2(i, hole0, hole1) { return (hole0).next; }
moveToFront_h3(i, hole0, hole1, hole2) { return this; }
moveToFront(i) {
    const hole0 = this.moveToFront_h0(i);
    const hole1 = this.moveToFront_h1(i, hole0);
    const hole2 = this.moveToFront_h2(i, hole0, hole1);
    const hole3 = this.moveToFront_h3(i, hole0, hole1, hole2);
    hole0.next = hole1;
    hole2.next = hole3;
    return hole2;
}