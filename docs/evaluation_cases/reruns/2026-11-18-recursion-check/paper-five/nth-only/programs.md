# nthNextRef だけを残した条件の合成結果

部品は Escher 由来の基本部品とフィールドの部品に `nthNextRef` を加えたもの。穴の式の読み方は `../readable.mjs` のとおり（ヒープ引数を省き、`nextOf(x, …)` を `x.next`、`nthNextRef` を `nthNext` と書く）。

## Kanon の記録のみ、HEAD 版（ID 順）

### setAt（全体検証 passed、評価用入力 132/132、記録の参照入力 15/15）

```js
setAt_h0(this, a, b) = nthNext(this, a)
setAt_h1(this, a, b, hole0) = b

setAt(a, b) {
    const hole0 = this.setAt_h0(a, b);
    const hole1 = this.setAt_h1(a, b, hole0);
    hole0.val = hole1;
}
```

### insert（全体検証 passed、評価用入力 132/132、記録の参照入力 15/15）

```js
insert_h0(this, i, arg, created0) = arg
insert_h1(this, i, arg, created0, hole0) = nthNext(this, (i + 1))
insert_h2(this, i, arg, created0, hole0, hole1) = nthNext(this, i)

insert(i, arg) {
    const created0 = new Node();
    const hole0 = this.insert_h0(i, arg, created0);
    const hole1 = this.insert_h1(i, arg, created0, hole0);
    const hole2 = this.insert_h2(i, arg, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    hole2.next = created0;
}
```

### append（全体検証 passed、評価用入力 9/24、記録の参照入力 6/15）

```js
append_h0(this, x, created0) = x
append_h1(this, x, created0, hole0) = ((nthNext(this, ((0 + 1) + 1)) === null) ? this.next : ((nthNext(this, (((0 + 1) + 1) + 1)) === null) ? nthNext(this, ((0 + 1) + 1)) : nthNext(this, (((0 + 1) + 1) + 1))))

append(x) {
    const created0 = new Node();
    const hole0 = this.append_h0(x, created0);
    const hole1 = this.append_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.next = created0;
}
```

### prepend（全体検証 passed、評価用入力 24/24、記録の参照入力 15/15）

```js
prepend_h0(this, x, created0) = x
prepend_h1(this, x, created0, hole0) = this

prepend(x) {
    const created0 = new Node();
    const hole0 = this.prepend_h0(x, created0);
    const hole1 = this.prepend_h1(x, created0, hole0);
    created0.val = hole0;
    created0.next = hole1;
    return created0;
}
```

### popBack（全体検証 passed、評価用入力 6/21、記録の参照入力 3/12）

```js
popBack_h0(this) = ((nthNext(this, (((0 + 1) + 1) + 1)) === null) ? this.next : nthNext(this, ((0 + 1) + 1)))

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
```

## Kanon の記録のみ、C1 版

### setAt（全体検証 passed、評価用入力 132/132、記録の参照入力 15/15）

```js
setAt_h0(this, a, b) = nthNext(this, a)
setAt_h1(this, a, b, hole0) = b

setAt(a, b) {
    const hole0 = this.setAt_h0(a, b);
    const hole1 = this.setAt_h1(a, b, hole0);
    hole0.val = hole1;
}
```

### insert（全体検証 passed、評価用入力 132/132、記録の参照入力 15/15）

```js
insert_h0(this, i, arg, created0) = arg
insert_h1(this, i, arg, created0, hole0) = nthNext(this, (i + 1))
insert_h2(this, i, arg, created0, hole0, hole1) = nthNext(this, i)

insert(i, arg) {
    const created0 = new Node();
    const hole0 = this.insert_h0(i, arg, created0);
    const hole1 = this.insert_h1(i, arg, created0, hole0);
    const hole2 = this.insert_h2(i, arg, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    hole2.next = created0;
}
```

### append（全体検証 passed、評価用入力 21/24、記録の参照入力 12/15）

```js
append_h0(this, x, created0) = x
append_h1(this, x, created0, hole0) = ((nthNext(this, ((0 + 1) + 1)) === null) ? this.next : append_h1(this.next, x, this, x))

append(x) {
    const created0 = new Node();
    const hole0 = this.append_h0(x, created0);
    const hole1 = this.append_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.next = created0;
}
```

### prepend（全体検証 passed、評価用入力 24/24、記録の参照入力 15/15）

```js
prepend_h0(this, x, created0) = x
prepend_h1(this, x, created0, hole0) = this

prepend(x) {
    const created0 = new Node();
    const hole0 = this.prepend_h0(x, created0);
    const hole1 = this.prepend_h1(x, created0, hole0);
    created0.val = hole0;
    created0.next = hole1;
    return created0;
}
```

### popBack（全体検証 passed、評価用入力 6/21、記録の参照入力 3/12）

```js
popBack_h0(this) = ((nthNext(this, (((0 + 1) + 1) + 1)) === null) ? this.next : nthNext(this, ((0 + 1) + 1)))

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
```

## 反例を追加（開発用）、HEAD 版

### setAt（全体検証 passed、評価用入力 132/132、記録の参照入力 15/15）

```js
setAt_h0(this, a, b) = nthNext(this, a)
setAt_h1(this, a, b, hole0) = b

setAt(a, b) {
    const hole0 = this.setAt_h0(a, b);
    const hole1 = this.setAt_h1(a, b, hole0);
    hole0.val = hole1;
}
```

### insert（全体検証 passed、評価用入力 132/132、記録の参照入力 15/15）

```js
insert_h0(this, i, arg, created0) = arg
insert_h1(this, i, arg, created0, hole0) = nthNext(this, (i + 1))
insert_h2(this, i, arg, created0, hole0, hole1) = nthNext(this, i)

insert(i, arg) {
    const created0 = new Node();
    const hole0 = this.insert_h0(i, arg, created0);
    const hole1 = this.insert_h1(i, arg, created0, hole0);
    const hole2 = this.insert_h2(i, arg, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    hole2.next = created0;
}
```

### append（全体検証 failed）

```js
append_h0(this, x, created0) = x
append_h1: 合成できなかった（escher-ts could not synthesize 'append_h1' within the configured budget）
```

### popBack（全体検証 passed、評価用入力 9/21、記録の参照入力 9/12）

```js
popBack_h0(this) = ((nthNext(this, ((0 + 1) + 1)) === null) ? this : ((nthNext(this, (((0 + 1) + 1) + 1)) === null) ? this.next : ((nthNext(this, ((((0 + 1) + 1) + 1) + 1)) === null) ? nthNext(this, ((0 + 1) + 1)) : nthNext(this, (((0 + 1) + 1) + 1)))))

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
```

## 反例を追加（開発用）、C1 版

### setAt（全体検証 passed、評価用入力 132/132、記録の参照入力 15/15）

```js
setAt_h0(this, a, b) = nthNext(this, a)
setAt_h1(this, a, b, hole0) = b

setAt(a, b) {
    const hole0 = this.setAt_h0(a, b);
    const hole1 = this.setAt_h1(a, b, hole0);
    hole0.val = hole1;
}
```

### insert（全体検証 passed、評価用入力 132/132、記録の参照入力 15/15）

```js
insert_h0(this, i, arg, created0) = arg
insert_h1(this, i, arg, created0, hole0) = nthNext(this, (i + 1))
insert_h2(this, i, arg, created0, hole0, hole1) = nthNext(this, i)

insert(i, arg) {
    const created0 = new Node();
    const hole0 = this.insert_h0(i, arg, created0);
    const hole1 = this.insert_h1(i, arg, created0, hole0);
    const hole2 = this.insert_h2(i, arg, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    hole2.next = created0;
}
```

### append（全体検証 passed、評価用入力 24/24、記録の参照入力 15/15）

```js
append_h0(this, x, created0) = x
append_h1(this, x, created0, hole0) = ((this.next === null) ? this : append_h1(this.next, x, this, x))

append(x) {
    const created0 = new Node();
    const hole0 = this.append_h0(x, created0);
    const hole1 = this.append_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.next = created0;
}
```

### popBack（全体検証 passed、評価用入力 21/21、記録の参照入力 12/12）

```js
popBack_h0(this) = ((nthNext(this, ((0 + 1) + 1)) === null) ? this : popBack_h0(this.next))

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
```
