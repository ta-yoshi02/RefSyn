insertAfter_h0(x, created0) { return x; }
insertAfter_h1(x, created0, hole0) { return this; }
insertAfter_h2(x, created0, hole0, hole1) { return (this).next; }
insertAfter(x) {
    const created0 = new Node();
    const hole0 = this.insertAfter_h0(x, created0);
    const hole1 = this.insertAfter_h1(x, created0, hole0);
    const hole2 = this.insertAfter_h2(x, created0, hole0, hole1);
    created0.val = hole0;
    created0.prev = hole1;
    created0.next = hole2;
    hole2.prev = created0;
    hole1.next = created0;
}