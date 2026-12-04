rotateLeft_h0() { return this; }
rotateLeft_h1(hole0) { return ((this).right).left; }
rotateLeft_h2(hole0, hole1) { return (this).right; }
rotateLeft() {
    const hole0 = this.rotateLeft_h0();
    const hole1 = this.rotateLeft_h1(hole0);
    const hole2 = this.rotateLeft_h2(hole0, hole1);
    hole0.right = hole1;
    hole2.left = hole0;
    return hole2;
}