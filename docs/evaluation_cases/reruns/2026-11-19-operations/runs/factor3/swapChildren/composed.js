swapChildren_h0() { return this; }
swapChildren_h1(hole0) { return (this).right; }
swapChildren_h2(hole0, hole1) { return (this).left; }
swapChildren() {
    const hole0 = this.swapChildren_h0();
    const hole1 = this.swapChildren_h1(hole0);
    const hole2 = this.swapChildren_h2(hole0, hole1);
    hole0.left = hole1;
    hole0.right = hole2;
}