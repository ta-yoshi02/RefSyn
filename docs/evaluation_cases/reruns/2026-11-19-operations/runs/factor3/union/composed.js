union_h0(other) { return (((this).rank === 0)) ? (this) : ((((((other).rank - 1) - 1) === 0)) ? (this) : (other)); }
union_h1(other, hole0) { return ((this === hole0)) ? (other) : (this); }
union(other) {
    const hole0 = this.union_h0(other);
    const hole1 = this.union_h1(other, hole0);
    hole0.parent = hole1;
}