rotateRight_h0() { return this; }
rotateRight_h1(hole0) { return ((this).left).right; }
rotateRight_h2(hole0, hole1) { return (this).left; }
rotateRight() {
    const hole0 = this.rotateRight_h0();
    const hole1 = this.rotateRight_h1(hole0);
    const hole2 = this.rotateRight_h2(hole0, hole1);
    hole0.left = hole1;
    hole2.right = hole0;
    return hole2;
}