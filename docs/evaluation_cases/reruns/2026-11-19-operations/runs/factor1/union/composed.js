union_h0(other) { return (((this).rank <= (other).rank)) ? (this) : (other); }
union_h1(other, hole0) { return ((this === hole0)) ? (other) : (this); }
union(other) {
    const hole0 = this.union_h0(other);
    const hole1 = this.union_h1(other, hole0);
    hole0.parent = hole1;
}