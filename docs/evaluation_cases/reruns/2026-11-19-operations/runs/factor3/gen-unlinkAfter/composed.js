unlinkAfter_h0(prev) { return prev; }
unlinkAfter_h1(prev, hole0) { return ((__refsynCur, __refsynSteps) => { while (__refsynSteps > 0 && __refsynCur !== null) { __refsynCur = (__refsynCur).next; __refsynSteps -= 1; } return __refsynCur; })(prev, ((0 + 1) + 1)); }
unlinkAfter_h2(prev, hole0, hole1) { return (prev).next; }
unlinkAfter(prev) {
    const hole0 = this.unlinkAfter_h0(prev);
    const hole1 = this.unlinkAfter_h1(prev, hole0);
    const hole2 = this.unlinkAfter_h2(prev, hole0, hole1);
    hole0.next = hole1;
    hole2.next = null;
}