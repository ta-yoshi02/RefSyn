# 合成結果（主結果、`python3 render.py` で生成）

## factor 3

### rotateRight3（26/26）

```js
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
```

### rotateRight4（26/26）

```js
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
```

### rotateLeft（23/23）

```js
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
```

### swapChildren（42/42）

```js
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
```

### insertAfter（28/28）

```js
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
```

### unlink（21/21）

```js
unlink_h0() { return (this).prev; }
unlink_h1(hole0) { return (this).next; }
unlink() {
    const hole0 = this.unlink_h0();
    const hole1 = this.unlink_h1(hole0);
    hole0.next = hole1;
    hole1.prev = hole0;
}
```

### union（18/24）

```js
union_h0(other) { return (((this).rank === 0)) ? (this) : ((((((other).rank - 1) - 1) === 0)) ? (this) : (other)); }
union_h1(other, hole0) { return ((this === hole0)) ? (other) : (this); }
union(other) {
    const hole0 = this.union_h0(other);
    const hole1 = this.union_h1(other, hole0);
    hole0.parent = hole1;
}
```

### gen-moveToFront（56/56）

```js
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
```

### gen-remove（72/72）

```js
remove_h0(node) { const __refsynCount = (__refsynObj) => { const __refsynSeen = new Set(); const __refsynStack = [__refsynObj]; while (__refsynStack.length > 0) { const __refsynCur = __refsynStack.pop(); if (__refsynCur === null || typeof __refsynCur !== "object" || __refsynSeen.has(__refsynCur)) { continue; } __refsynSeen.add(__refsynCur); __refsynStack.push((__refsynCur).next); } return __refsynSeen.size; }; const __refsynRec = (__refsynSelf, node) => ((node === (__refsynSelf).next)) ? (__refsynSelf) : (((__refsynNext, __refsynArg0) => { if (!(__refsynCount(__refsynNext) < __refsynCount(__refsynSelf))) { throw new RangeError("refsyn: remove_h0 recursion does not shrink its receiver"); } return __refsynRec(__refsynNext, __refsynArg0); })((__refsynSelf).next, node)); return __refsynRec(this, node); }
remove_h1(node, hole0) { return (node).next; }
remove_h2(node, hole0, hole1) { return node; }
remove(node) {
    const hole0 = this.remove_h0(node);
    const hole1 = this.remove_h1(node, hole0);
    const hole2 = this.remove_h2(node, hole0, hole1);
    hole0.next = hole1;
    hole2.next = null;
}
```

### gen-unlinkAfter（72/72）

```js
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
```

### gen-bstGet（36/122）

```js
bstGet_h0(k) { const __refsynCount = (__refsynObj) => { const __refsynSeen = new Set(); const __refsynStack = [__refsynObj]; while (__refsynStack.length > 0) { const __refsynCur = __refsynStack.pop(); if (__refsynCur === null || typeof __refsynCur !== "object" || __refsynSeen.has(__refsynCur)) { continue; } __refsynSeen.add(__refsynCur); __refsynStack.push((__refsynCur).left); } return __refsynSeen.size; }; const __refsynRec = (__refsynSelf, k) => (!((k <= (__refsynSelf).val))) ? (((__refsynSelf).right).left) : (((((__refsynCur, __refsynSteps) => { while (__refsynSteps > 0 && __refsynCur !== null) { __refsynCur = (__refsynCur).left; __refsynSteps -= 1; } return __refsynCur; })(__refsynSelf, ((0 + 1) + 1)) === null)) ? (__refsynSelf) : ((((__refsynNext, __refsynArg0) => { if (!(__refsynCount(__refsynNext) < __refsynCount(__refsynSelf))) { throw new RangeError("refsyn: bstGet_h0 recursion does not shrink its receiver"); } return __refsynRec(__refsynNext, __refsynArg0); })((__refsynSelf).left, k)).left)); return __refsynRec(this, k); }
bstGet(k) {
    const hole0 = this.bstGet_h0(k);
    return hole0;
}
```

## factor 1

### rotateRight3（26/26）

```js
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
```

### rotateRight4（26/26）

```js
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
```

### rotateLeft（23/23）

```js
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
```

### swapChildren（42/42）

```js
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
```

### insertAfter（28/28）

```js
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
```

### unlink（21/21）

```js
unlink_h0() { return (this).prev; }
unlink_h1(hole0) { return (this).next; }
unlink() {
    const hole0 = this.unlink_h0();
    const hole1 = this.unlink_h1(hole0);
    hole0.next = hole1;
    hole1.prev = hole0;
}
```

### union（24/24）

```js
union_h0(other) { return (((this).rank <= (other).rank)) ? (this) : (other); }
union_h1(other, hole0) { return ((this === hole0)) ? (other) : (this); }
union(other) {
    const hole0 = this.union_h0(other);
    const hole1 = this.union_h1(other, hole0);
    hole0.parent = hole1;
}
```

### gen-moveToFront（56/56）

```js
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
```

### gen-remove（failed）

- remove_h0: escher-ts could not synthesize 'remove_h0' within the configured budget（2002 ms）
- remove_h1: `nextOf(@node, @nodeHeap, @nodeHeap)`（8 ms）
- remove_h2: `@node`（1 ms）

### gen-unlinkAfter（72/72）

```js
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
```

### gen-bstGet（failed）

- bstGet_h0: escher-ts could not synthesize 'bstGet_h0' within the configured budget（8057 ms）
