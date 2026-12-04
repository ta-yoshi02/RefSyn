# 合成結果の一覧

`render.mjs` が各 `response.json` から作った。穴の式は escher-ts の項を JS 風に読み替えたもので、ヒープ引数を省き、`nextOf(x, …)` を `x.next`、`loadInt(valHeap, valOf(x, …))` を `x.val`、`nthNextRef` を `nthNext` などと書いた。実際に実行したコードは各 `response.json` の `code` である。

## Kanon の記録のみ、論文時点の部品（full）、C1 版

### setAt（全体検証：passed、記録の参照15入力：15/15）

```js
setAt_h0(this, a, b) = nthNext(this, a)
setAt_h1(this, a, b, hole0) = b

setAt(a, b) {
    const hole0 = this.setAt_h0(a, b);
    const hole1 = this.setAt_h1(a, b, hole0);
    hole0.val = hole1;
}
```

### insert（全体検証：passed、記録の参照15入力：15/15）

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

### append（全体検証：passed、記録の参照15入力：15/15）

```js
append_h0(this, x, created0) = x
append_h1(this, x, created0, hole0) = lastPtr(this)

append(x) {
    const created0 = new Node();
    const hole0 = this.append_h0(x, created0);
    const hole1 = this.append_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.next = created0;
}
```

### prepend（全体検証：passed、記録の参照15入力：15/15）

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

### popBack（全体検証：passed、記録の参照15入力：12/12）

```js
popBack_h0(this) = penultimate(this)

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
```

## Kanon の記録のみ、4部品なし（base）、HEAD 版（ID 順）

### setAt（全体検証：passed、記録の参照15入力：13/15）

```js
setAt_h0(this, a, b) = ((a === 0) ? this : ((((a - 1) - 1) === 0) ? this.next.next : this.next.next.next))
setAt_h1(this, a, b, hole0) = b

setAt(a, b) {
    const hole0 = this.setAt_h0(a, b);
    const hole1 = this.setAt_h1(a, b, hole0);
    hole0.val = hole1;
}
```

### insert（全体検証：passed、記録の参照15入力：13/15）

```js
insert_h0(this, i, arg, created0) = arg
insert_h1(this, i, arg, created0, hole0) = ((i === 0) ? this.next : (((i - 1) === 0) ? this.next.next : this.next.next.next))
insert_h2(this, i, arg, created0, hole0, hole1) = ((i === 0) ? this : (((i - 1) === 0) ? this.next : this.next.next))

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

### append（全体検証：passed、記録の参照15入力：6/15）

```js
append_h0(this, x, created0) = x
append_h1(this, x, created0, hole0) = ((this.next.next === null) ? this.next : ((this.next.next.next !== null) ? this.next.next.next : this.next.next))

append(x) {
    const created0 = new Node();
    const hole0 = this.append_h0(x, created0);
    const hole1 = this.append_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.next = created0;
}
```

### prepend（全体検証：passed、記録の参照15入力：15/15）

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

### popBack（全体検証：passed、記録の参照15入力：3/12）

```js
popBack_h0(this) = ((this.next.next.next !== null) ? this.next.next : this.next)

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
```

## Kanon の記録のみ、4部品なし、C1 版

### setAt（全体検証：passed、記録の参照15入力：13/15、評価用入力：57/132）

```js
setAt_h0(this, a, b) = ((a === 0) ? this : ((((a - 1) - 1) === 0) ? this.next.next : this.next.next.next))
setAt_h1(this, a, b, hole0) = b

setAt(a, b) {
    const hole0 = this.setAt_h0(a, b);
    const hole1 = this.setAt_h1(a, b, hole0);
    hole0.val = hole1;
}
```

### insert（全体検証：passed、記録の参照15入力：13/15、評価用入力：63/132）

```js
insert_h0(this, i, arg, created0) = arg
insert_h1(this, i, arg, created0, hole0) = ((i === 0) ? this.next : (((i - 1) === 0) ? this.next.next : this.next.next.next))
insert_h2(this, i, arg, created0, hole0, hole1) = ((i === 0) ? this : (((i - 1) === 0) ? this.next : this.next.next))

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

### append（全体検証：passed、記録の参照15入力：12/15、評価用入力：21/24）

```js
append_h0(this, x, created0) = x
append_h1(this, x, created0, hole0) = ((this.next.next === null) ? this.next : append_h1(this.next, x, this, x))

append(x) {
    const created0 = new Node();
    const hole0 = this.append_h0(x, created0);
    const hole1 = this.append_h1(x, created0, hole0);
    created0.val = hole0;
    hole1.next = created0;
}
```

### prepend（全体検証：passed、記録の参照15入力：15/15）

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

### popBack（全体検証：passed、記録の参照15入力：3/12、評価用入力：6/21）

```js
popBack_h0(this) = ((this.next.next.next !== null) ? this.next.next : this.next)

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
```

## 反例を追加（開発用）、4部品なし、HEAD 版

### setAt（全体検証：failed）

```js
setAt_h0: 合成できなかった（escher-ts could not synthesize 'setAt_h0' within the configured budget）
setAt_h1(this, a, b, hole0) = b
```

### insert（全体検証：failed）

```js
insert_h0(this, i, arg, created0) = arg
insert_h1: 合成できなかった（escher-ts could not synthesize 'insert_h1' within the configured budget）
insert_h2: 合成できなかった（escher-ts could not synthesize 'insert_h2' within the configured budget）
```

### append（全体検証：failed）

```js
append_h0(this, x, created0) = x
append_h1: 合成できなかった（escher-ts could not synthesize 'append_h1' within the configured budget）
```

### popBack（全体検証：passed、評価用入力：8/21）

```js
popBack_h0(this) = ((this.next.next === null) ? this : ((this.next.next.next === null) ? this.next : ((this.next.val >= 0) ? this.next.next : this.next.next.next)))

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
```

## 反例を追加（開発用）、4部品なし、C1 版

### setAt（全体検証：passed、評価用入力：132/132）

```js
setAt_h0(this, a, b) = ((a === 0) ? this : setAt_h0(this.next, (a - 1), a))
setAt_h1(this, a, b, hole0) = b

setAt(a, b) {
    const hole0 = this.setAt_h0(a, b);
    const hole1 = this.setAt_h1(a, b, hole0);
    hole0.val = hole1;
}
```

### insert（全体検証：failed）

```js
insert_h0(this, i, arg, created0) = arg
insert_h1: 合成できなかった（escher-ts could not synthesize 'insert_h1' within the configured budget）
insert_h2: 合成できなかった（escher-ts could not synthesize 'insert_h2' within the configured budget）
```

### append（全体検証：passed、評価用入力：24/24）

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

### popBack（全体検証：passed、評価用入力：21/21）

```js
popBack_h0(this) = ((this.next.next === null) ? this : popBack_h0(this.next))

popBack() {
    const hole0 = this.popBack_h0();
    hole0.next = null;
}
```
