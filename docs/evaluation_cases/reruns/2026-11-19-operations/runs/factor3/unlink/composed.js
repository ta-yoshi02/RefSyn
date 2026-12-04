unlink_h0() { return (this).prev; }
unlink_h1(hole0) { return (this).next; }
unlink() {
    const hole0 = this.unlink_h0();
    const hole1 = this.unlink_h1(hole0);
    hole0.next = hole1;
    hole1.prev = hole0;
}