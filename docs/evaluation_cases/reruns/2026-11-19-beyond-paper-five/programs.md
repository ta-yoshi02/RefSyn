# 合成結果

穴の式は escher-ts の項を JS 風に読み替えたもの（`readable.mjs`。ヒープ引数を省き、`nextOf(x, …)` を `x.next`、`nthNextRef` を `nthNext` と書く）。実際に実行したコードは各 `response.json` の `code`。

## 主結果（事前に決めた条件）

### getAt（評価用入力 165/165）

```js
getAt_h0(this, i) = nthNext(this, i)

getAt(i) {
    const hole0 = this.getAt_h0(i);
    return hole0;
}
```

### setLast（評価用入力 30/30）

```js
setLast_h0(this, v) = ((this.next === null) ? this : setLast_h0(this.next, v))
setLast_h1(this, v, hole0) = v

setLast(v) {
    const hole0 = this.setLast_h0(v);
    const hole1 = this.setLast_h1(v, hole0);
    hole0.val = hole1;
}
```

### removeAfter（評価用入力 108/108）

```js
removeAfter_h0(this, i) = nthNext(this, i)
removeAfter_h1(this, i, hole0) = nthNext(this, ((i + 1) + 1))

removeAfter(i) {
    const hole0 = this.removeAfter_h0(i);
    const hole1 = this.removeAfter_h1(i, hole0);
    hole0.next = hole1;
}
```

### popFront（評価用入力 27/27）

```js
popFront_h0(this) = this
popFront_h1(this, hole0) = this.next

popFront() {
    const hole0 = this.popFront_h0();
    const hole1 = this.popFront_h1(hole0);
    hole0.next = null;
    return hole1;
}
```

### insertBeforeLast（評価用入力 3/27）

```js
insertBeforeLast_h0(this, x, created0) = x
insertBeforeLast_h1(this, x, created0, hole0) = ((this.val >= 0) ? this.next : ((((this.val + 1) + 1) === 0) ? nthNext(this, ((((((0 + 1) + 1) + 1) + 1) + 1) + 1)) : nthNext(this, (((0 + 1) + 1) + 1))))
insertBeforeLast_h2(this, x, created0, hole0, hole1) = ((hole1 === this.next) ? this : ((hole1.val >= 0) ? nthNext(this, ((0 + 1) + 1)) : nthNext(this, (((((0 + 1) + 1) + 1) + 1) + 1))))

insertBeforeLast(x) {
    const created0 = new Node();
    const hole0 = this.insertBeforeLast_h0(x, created0);
    const hole1 = this.insertBeforeLast_h1(x, created0, hole0);
    const hole2 = this.insertBeforeLast_h2(x, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    hole2.next = created0;
}
```

### setFirstWith（評価用入力 36/165）

```js
setFirstWith_h0(this, t, v) = ((this.next === null) ? this : ((t >= 0) ? this.next : setFirstWith_h0(this.next, t, t)))
setFirstWith_h1(this, t, v, hole0) = v

setFirstWith(t, v) {
    const hole0 = this.setFirstWith_h0(t, v);
    const hole1 = this.setFirstWith_h1(t, v, hole0);
    hole0.val = hole1;
}
```

### swapFirstTwo（評価用入力 24/24）

```js
swapFirstTwo_h0(this) = this
swapFirstTwo_h1(this, hole0) = nthNext(this, ((0 + 1) + 1))
swapFirstTwo_h2(this, hole0, hole1) = this.next

swapFirstTwo() {
    const hole0 = this.swapFirstTwo_h0();
    const hole1 = this.swapFirstTwo_h1(hole0);
    const hole2 = this.swapFirstTwo_h2(hole0, hole1);
    hole0.next = hole1;
    hole2.next = hole0;
    return hole2;
}
```

### dllPushBack（全体検証 failed）

```js
dllPushBack_h0(this, x, created0) = x
dllPushBack_h1: 失敗（heap variable 'nextHeap' cannot appear directly in generated JS）
```

### dllInsertAfter（評価用入力 90/90）

```js
dllInsertAfter_h0(this, i, x, created0) = x
dllInsertAfter_h1(this, i, x, created0, hole0) = nthNext(this, (i + 1))
dllInsertAfter_h2(this, i, x, created0, hole0, hole1) = hole1.prev

dllInsertAfter(i, x) {
    const created0 = new DNode();
    const hole0 = this.dllInsertAfter_h0(i, x, created0);
    const hole1 = this.dllInsertAfter_h1(i, x, created0, hole0);
    const hole2 = this.dllInsertAfter_h2(i, x, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    created0.prev = hole2;
    hole2.next = created0;
    hole1.prev = created0;
}
```

### dllPopBack（評価用入力 2/18）

```js
dllPopBack_h0(this) = ((this.val >= 0) ? this : ((((this.val + 1) + 1) === 0) ? nthNext(this, (((((0 + 1) + 1) + 1) + 1) + 1)) : nthNext(this, ((0 + 1) + 1))))
dllPopBack_h1(this, hole0) = hole0.next

dllPopBack() {
    const hole0 = this.dllPopBack_h0();
    const hole1 = this.dllPopBack_h1(hole0);
    hole0.next = null;
    hole1.prev = null;
}
```

### dllPopFront（評価用入力 18/18）

```js
dllPopFront_h0(this) = this
dllPopFront_h1(this, hole0) = this.next

dllPopFront() {
    const hole0 = this.dllPopFront_h0();
    const hole1 = this.dllPopFront_h1(hole0);
    hole0.next = null;
    hole1.prev = null;
    return hole1;
}
```

### addLeftmost（全体検証 failed）

```js
addLeftmost_h0(this, x, created0) = x
addLeftmost_h1: 失敗（heap variable 'leftHeap' cannot appear directly in generated JS）
```

### addRightmost（全体検証 failed）

```js
addRightmost_h0(this, x, created0) = x
addRightmost_h1: 失敗（heap variable 'leftHeap' cannot appear directly in generated JS）
```

## 開発用：equal を外した

### getAt（評価用入力 165/165）

```js
getAt_h0(this, i) = nthNext(this, i)

getAt(i) {
    const hole0 = this.getAt_h0(i);
    return hole0;
}
```

### setLast（評価用入力 30/30）

```js
setLast_h0(this, v) = ((this.next === null) ? this : setLast_h0(this.next, v))
setLast_h1(this, v, hole0) = v

setLast(v) {
    const hole0 = this.setLast_h0(v);
    const hole1 = this.setLast_h1(v, hole0);
    hole0.val = hole1;
}
```

### removeAfter（評価用入力 108/108）

```js
removeAfter_h0(this, i) = nthNext(this, i)
removeAfter_h1(this, i, hole0) = nthNext(this, ((i + 1) + 1))

removeAfter(i) {
    const hole0 = this.removeAfter_h0(i);
    const hole1 = this.removeAfter_h1(i, hole0);
    hole0.next = hole1;
}
```

### popFront（評価用入力 27/27）

```js
popFront_h0(this) = this
popFront_h1(this, hole0) = this.next

popFront() {
    const hole0 = this.popFront_h0();
    const hole1 = this.popFront_h1(hole0);
    hole0.next = null;
    return hole1;
}
```

### insertBeforeLast（全体検証 failed）

```js
insertBeforeLast_h0(this, x, created0) = x
insertBeforeLast_h1: 失敗（Maximum call stack size exceeded）
insertBeforeLast_h2(this, x, created0, hole0, hole1) = ((this.val >= 0) ? this : ((hole1.val >= 0) ? nthNext(this, ((0 + 1) + 1)) : nthNext(this, (((((0 + 1) + 1) + 1) + 1) + 1))))
```

### setFirstWith（評価用入力 36/165）

```js
setFirstWith_h0(this, t, v) = ((this.next === null) ? this : ((t >= 0) ? this.next : setFirstWith_h0(this.next, t, t)))
setFirstWith_h1(this, t, v, hole0) = v

setFirstWith(t, v) {
    const hole0 = this.setFirstWith_h0(t, v);
    const hole1 = this.setFirstWith_h1(t, v, hole0);
    hole0.val = hole1;
}
```

### swapFirstTwo（評価用入力 24/24）

```js
swapFirstTwo_h0(this) = this
swapFirstTwo_h1(this, hole0) = nthNext(this, ((0 + 1) + 1))
swapFirstTwo_h2(this, hole0, hole1) = this.next

swapFirstTwo() {
    const hole0 = this.swapFirstTwo_h0();
    const hole1 = this.swapFirstTwo_h1(hole0);
    const hole2 = this.swapFirstTwo_h2(hole0, hole1);
    hole0.next = hole1;
    hole2.next = hole0;
    return hole2;
}
```

### dllPushBack（評価用入力 20/20）

```js
dllPushBack_h0(this, x, created0) = x
dllPushBack_h1(this, x, created0, hole0) = ((this.next === null) ? this : dllPushBack_h1(this.next, x, this, x))

dllPushBack(x) {
    const created0 = new DNode();
    const hole0 = this.dllPushBack_h0(x, created0);
    const hole1 = this.dllPushBack_h1(x, created0, hole0);
    created0.val = hole0;
    created0.prev = hole1;
    hole1.next = created0;
}
```

### dllInsertAfter（評価用入力 90/90）

```js
dllInsertAfter_h0(this, i, x, created0) = x
dllInsertAfter_h1(this, i, x, created0, hole0) = nthNext(this, (i + 1))
dllInsertAfter_h2(this, i, x, created0, hole0, hole1) = hole1.prev

dllInsertAfter(i, x) {
    const created0 = new DNode();
    const hole0 = this.dllInsertAfter_h0(i, x, created0);
    const hole1 = this.dllInsertAfter_h1(i, x, created0, hole0);
    const hole2 = this.dllInsertAfter_h2(i, x, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    created0.prev = hole2;
    hole2.next = created0;
    hole1.prev = created0;
}
```

### dllPopBack（評価用入力 2/18）

```js
dllPopBack_h0(this) = ((this.val >= 0) ? this : ((((this.val + 1) + 1) === 0) ? nthNext(this, (((((0 + 1) + 1) + 1) + 1) + 1)) : nthNext(this, ((0 + 1) + 1))))
dllPopBack_h1(this, hole0) = hole0.next

dllPopBack() {
    const hole0 = this.dllPopBack_h0();
    const hole1 = this.dllPopBack_h1(hole0);
    hole0.next = null;
    hole1.prev = null;
}
```

### dllPopFront（評価用入力 18/18）

```js
dllPopFront_h0(this) = this
dllPopFront_h1(this, hole0) = this.next

dllPopFront() {
    const hole0 = this.dllPopFront_h0();
    const hole1 = this.dllPopFront_h1(hole0);
    hole0.next = null;
    hole1.prev = null;
    return hole1;
}
```

### addLeftmost（評価用入力 18/30）

```js
addLeftmost_h0(this, x, created0) = x
addLeftmost_h1(this, x, created0, hole0) = ((this.left === null) ? this : ((this.right.right !== null) ? nthNext(this, (((((0 + 1) + 1) + 1) + 1) + 1)) : nthNext(this, ((0 + 1) + 1))))

addLeftmost(x) {
    const created0 = new TNode();
    const hole0 = this.addLeftmost_h0(x, created0);
    const hole1 = this.addLeftmost_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.left = created0;
}
```

### addRightmost（評価用入力 9/30）

```js
addRightmost_h0(this, x, created0) = x
addRightmost_h1(this, x, created0, hole0) = ((this.left === null) ? this : ((this.left.left !== null) ? nthNext(this, (((((0 + 1) + 1) + 1) + 1) + 1)) : nthNext(this, ((0 + 1) + 1))))

addRightmost(x) {
    const created0 = new TNode();
    const hole0 = this.addRightmost_h0(x, created0);
    const hole1 = this.addRightmost_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.right = created0;
}
```

## 開発用：実演の値を正の数にした

### getAt（評価用入力 165/165）

```js
getAt_h0(this, i) = nthNext(this, i)

getAt(i) {
    const hole0 = this.getAt_h0(i);
    return hole0;
}
```

### setLast（評価用入力 30/30）

```js
setLast_h0(this, v) = ((this.next === null) ? this : setLast_h0(this.next, v))
setLast_h1(this, v, hole0) = v

setLast(v) {
    const hole0 = this.setLast_h0(v);
    const hole1 = this.setLast_h1(v, hole0);
    hole0.val = hole1;
}
```

### removeAfter（評価用入力 108/108）

```js
removeAfter_h0(this, i) = nthNext(this, i)
removeAfter_h1(this, i, hole0) = nthNext(this, ((i + 1) + 1))

removeAfter(i) {
    const hole0 = this.removeAfter_h0(i);
    const hole1 = this.removeAfter_h1(i, hole0);
    hole0.next = hole1;
}
```

### popFront（評価用入力 27/27）

```js
popFront_h0(this) = this
popFront_h1(this, hole0) = this.next

popFront() {
    const hole0 = this.popFront_h0();
    const hole1 = this.popFront_h1(hole0);
    hole0.next = null;
    return hole1;
}
```

### insertBeforeLast（評価用入力 27/27）

```js
insertBeforeLast_h0(this, x, created0) = x
insertBeforeLast_h1(this, x, created0, hole0) = ((nthNext(this, ((0 + 1) + 1)) === null) ? this.next : insertBeforeLast_h1(this.next, x, this, x))
insertBeforeLast_h2(this, x, created0, hole0, hole1) = ((hole1 === this.next) ? this : insertBeforeLast_h2(this.next, x, this, x, hole1))

insertBeforeLast(x) {
    const created0 = new Node();
    const hole0 = this.insertBeforeLast_h0(x, created0);
    const hole1 = this.insertBeforeLast_h1(x, created0, hole0);
    const hole2 = this.insertBeforeLast_h2(x, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    hole2.next = created0;
}
```

### setFirstWith（全体検証 unavailable）

```js
```

### swapFirstTwo（評価用入力 24/24）

```js
swapFirstTwo_h0(this) = this
swapFirstTwo_h1(this, hole0) = nthNext(this, ((0 + 1) + 1))
swapFirstTwo_h2(this, hole0, hole1) = this.next

swapFirstTwo() {
    const hole0 = this.swapFirstTwo_h0();
    const hole1 = this.swapFirstTwo_h1(hole0);
    const hole2 = this.swapFirstTwo_h2(hole0, hole1);
    hole0.next = hole1;
    hole2.next = hole0;
    return hole2;
}
```

### dllPushBack（全体検証 failed）

```js
dllPushBack_h0(this, x, created0) = x
dllPushBack_h1: 失敗（heap variable 'nextHeap' cannot appear directly in generated JS）
```

### dllInsertAfter（評価用入力 90/90）

```js
dllInsertAfter_h0(this, i, x, created0) = x
dllInsertAfter_h1(this, i, x, created0, hole0) = nthNext(this, (i + 1))
dllInsertAfter_h2(this, i, x, created0, hole0, hole1) = hole1.prev

dllInsertAfter(i, x) {
    const created0 = new DNode();
    const hole0 = this.dllInsertAfter_h0(i, x, created0);
    const hole1 = this.dllInsertAfter_h1(i, x, created0, hole0);
    const hole2 = this.dllInsertAfter_h2(i, x, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    created0.prev = hole2;
    hole2.next = created0;
    hole1.prev = created0;
}
```

### dllPopBack（評価用入力 18/18）

```js
dllPopBack_h0(this) = ((nthNext(this, ((0 + 1) + 1)) === null) ? this : dllPopBack_h0(this.next))
dllPopBack_h1(this, hole0) = hole0.next

dllPopBack() {
    const hole0 = this.dllPopBack_h0();
    const hole1 = this.dllPopBack_h1(hole0);
    hole0.next = null;
    hole1.prev = null;
}
```

### dllPopFront（評価用入力 18/18）

```js
dllPopFront_h0(this) = this
dllPopFront_h1(this, hole0) = this.next

dllPopFront() {
    const hole0 = this.dllPopFront_h0();
    const hole1 = this.dllPopFront_h1(hole0);
    hole0.next = null;
    hole1.prev = null;
    return hole1;
}
```

### addLeftmost（全体検証 failed）

```js
addLeftmost_h0(this, x, created0) = x
addLeftmost_h1: 失敗（heap variable 'leftHeap' cannot appear directly in generated JS）
```

### addRightmost（全体検証 failed）

```js
addRightmost_h0(this, x, created0) = x
addRightmost_h1: 失敗（heap variable 'leftHeap' cannot appear directly in generated JS）
```

## 開発用：正の数の値、equal なし

### getAt（評価用入力 165/165）

```js
getAt_h0(this, i) = nthNext(this, i)

getAt(i) {
    const hole0 = this.getAt_h0(i);
    return hole0;
}
```

### setLast（評価用入力 30/30）

```js
setLast_h0(this, v) = ((this.next === null) ? this : setLast_h0(this.next, v))
setLast_h1(this, v, hole0) = v

setLast(v) {
    const hole0 = this.setLast_h0(v);
    const hole1 = this.setLast_h1(v, hole0);
    hole0.val = hole1;
}
```

### removeAfter（評価用入力 108/108）

```js
removeAfter_h0(this, i) = nthNext(this, i)
removeAfter_h1(this, i, hole0) = nthNext(this, ((i + 1) + 1))

removeAfter(i) {
    const hole0 = this.removeAfter_h0(i);
    const hole1 = this.removeAfter_h1(i, hole0);
    hole0.next = hole1;
}
```

### popFront（評価用入力 27/27）

```js
popFront_h0(this) = this
popFront_h1(this, hole0) = this.next

popFront() {
    const hole0 = this.popFront_h0();
    const hole1 = this.popFront_h1(hole0);
    hole0.next = null;
    return hole1;
}
```

### insertBeforeLast（評価用入力 27/27）

```js
insertBeforeLast_h0(this, x, created0) = x
insertBeforeLast_h1(this, x, created0, hole0) = ((nthNext(this, ((0 + 1) + 1)) === null) ? this.next : insertBeforeLast_h1(this.next, x, this, x))
insertBeforeLast_h2(this, x, created0, hole0, hole1) = ((nthNext(this, ((0 + 1) + 1)) === null) ? this : insertBeforeLast_h2(this.next, x, this, x, this))

insertBeforeLast(x) {
    const created0 = new Node();
    const hole0 = this.insertBeforeLast_h0(x, created0);
    const hole1 = this.insertBeforeLast_h1(x, created0, hole0);
    const hole2 = this.insertBeforeLast_h2(x, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    hole2.next = created0;
}
```

### setFirstWith（全体検証 unavailable）

```js
```

### swapFirstTwo（評価用入力 24/24）

```js
swapFirstTwo_h0(this) = this
swapFirstTwo_h1(this, hole0) = nthNext(this, ((0 + 1) + 1))
swapFirstTwo_h2(this, hole0, hole1) = this.next

swapFirstTwo() {
    const hole0 = this.swapFirstTwo_h0();
    const hole1 = this.swapFirstTwo_h1(hole0);
    const hole2 = this.swapFirstTwo_h2(hole0, hole1);
    hole0.next = hole1;
    hole2.next = hole0;
    return hole2;
}
```

### dllPushBack（評価用入力 20/20）

```js
dllPushBack_h0(this, x, created0) = x
dllPushBack_h1(this, x, created0, hole0) = ((this.next === null) ? this : dllPushBack_h1(this.next, x, this, x))

dllPushBack(x) {
    const created0 = new DNode();
    const hole0 = this.dllPushBack_h0(x, created0);
    const hole1 = this.dllPushBack_h1(x, created0, hole0);
    created0.val = hole0;
    created0.prev = hole1;
    hole1.next = created0;
}
```

### dllInsertAfter（評価用入力 90/90）

```js
dllInsertAfter_h0(this, i, x, created0) = x
dllInsertAfter_h1(this, i, x, created0, hole0) = nthNext(this, (i + 1))
dllInsertAfter_h2(this, i, x, created0, hole0, hole1) = hole1.prev

dllInsertAfter(i, x) {
    const created0 = new DNode();
    const hole0 = this.dllInsertAfter_h0(i, x, created0);
    const hole1 = this.dllInsertAfter_h1(i, x, created0, hole0);
    const hole2 = this.dllInsertAfter_h2(i, x, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    created0.prev = hole2;
    hole2.next = created0;
    hole1.prev = created0;
}
```

### dllPopBack（評価用入力 18/18）

```js
dllPopBack_h0(this) = ((nthNext(this, ((0 + 1) + 1)) === null) ? this : dllPopBack_h0(this.next))
dllPopBack_h1(this, hole0) = hole0.next

dllPopBack() {
    const hole0 = this.dllPopBack_h0();
    const hole1 = this.dllPopBack_h1(hole0);
    hole0.next = null;
    hole1.prev = null;
}
```

### dllPopFront（評価用入力 18/18）

```js
dllPopFront_h0(this) = this
dllPopFront_h1(this, hole0) = this.next

dllPopFront() {
    const hole0 = this.dllPopFront_h0();
    const hole1 = this.dllPopFront_h1(hole0);
    hole0.next = null;
    hole1.prev = null;
    return hole1;
}
```

### addLeftmost（評価用入力 18/30）

```js
addLeftmost_h0(this, x, created0) = x
addLeftmost_h1(this, x, created0, hole0) = ((this.left === null) ? this : ((this.right.right !== null) ? nthNext(this, (((((0 + 1) + 1) + 1) + 1) + 1)) : nthNext(this, ((0 + 1) + 1))))

addLeftmost(x) {
    const created0 = new TNode();
    const hole0 = this.addLeftmost_h0(x, created0);
    const hole1 = this.addLeftmost_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.left = created0;
}
```

### addRightmost（評価用入力 9/30）

```js
addRightmost_h0(this, x, created0) = x
addRightmost_h1(this, x, created0, hole0) = ((this.left === null) ? this : ((this.left.left !== null) ? nthNext(this, (((((0 + 1) + 1) + 1) + 1) + 1)) : nthNext(this, ((0 + 1) + 1))))

addRightmost(x) {
    const created0 = new TNode();
    const hole0 = this.addRightmost_h0(x, created0);
    const hole1 = this.addRightmost_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.right = created0;
}
```
