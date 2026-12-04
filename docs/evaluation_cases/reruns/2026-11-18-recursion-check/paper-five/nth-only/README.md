# nthNextRef だけを残した条件（2026-11-18、未コミット）

## 条件と経緯

部品は、Escher 由来の基本部品（`isNull`、`equal`、`and`、`or`、`not`、`isZero`、`isNonNeg`、`zero`、`inc`、`dec`）、フィールドの部品、`nthNextRef` である。`last_ptr`、`penultimateRef`、`findByValueRef` を外した。
この条件は、4部品あり／なしの結果（`../README.md`、`../counterexamples/README.md`）を見たあとで決めた。insert が4部品なしでは予算内に合成できなかったことも、決める前に分かっていた。
設計としては「指定回数の走査は部品として与え、終端条件で止まる走査は合成させる」ことに当たる。

探索予算は既定（`maxCost=20`、尺度ごとに `timeoutMs=2000`）。実演は二通りで、Kanon の記録だけの場合と、`../counterexamples` の反例（開発用）を足した場合である。評価は `../counterexamples/heldout.mjs`（反例の選択に使っていない入力）と、記録の参照入力で行った。再実行は `python3 run.py`、表示は `node render.mjs`（`programs.md`）。

## 結果（評価用入力での一致数）

| メソッド | 記録のみ・HEAD 版 | 記録のみ・C1 版 | 反例あり・HEAD 版 | 反例あり・C1 版 |
| --- | --- | --- | --- | --- |
| setAt | 132/132 | 132/132 | 132/132 | 132/132 |
| insert | 132/132 | 132/132 | 132/132 | 132/132 |
| append | 9/24 | 21/24 | 合成できない | **24/24** |
| prepend | 24/24 | 24/24 | （反例なし） | （反例なし） |
| popBack | 6/21 | 6/21 | 9/21 | **21/21** |

大規模な差分比較（`whole_method_validation_tests` の5本。保存済みの評価ケースから合成し、反例は足していない）は、HEAD 版、C1 版とも setAt、insert、prepend が ok で、append と popBack が FAILED だった。

## 合成結果（反例あり・C1 版。全条件は `programs.md`）

```js
setAt_h0(this, a, b)                       = nthNext(this, a)
insert_h1(this, i, arg, created0, hole0)    = nthNext(this, i + 1)
insert_h2(this, i, arg, created0, hole0, hole1) = nthNext(this, i)
append_h1(this, x, created0, hole0)        = (this.next === null) ? this : append_h1(this.next, x, this, x)
prepend_h1(this, x, created0, hole0)       = this
popBack_h0(this)                           = (nthNext(this, 2) === null) ? this : popBack_h0(this.next)
```

popBack の条件 `nthNext(this, 2) === null` は `this.next.next === null` と同じ意味で、`nthNextRef` を定数回の読み取りに使っている。

## 読み取れること

- **setAt と insert は、記録の実演だけで、どちらのアダプターでも `nthNext` を一回呼ぶ式になった。** 位置探索は `nthNextRef` が担っており、合成したのはアクセス先の引数（`a`、`i + 1`、`i`）と更新の組合せである。4部品なしでは insert が予算内に合成できなかったので、この条件の insert の成功は `nthNextRef` に依存している。
- **append と popBack は、`nthNextRef` があっても記録の実演だけでは誤る。** 終端で止まる走査は合成する必要があり、そのためには境界の実演（append は長さ1、popBack は長さ2）が要る。反例を足すと、C1 版でだけ正しい再帰式になった。
- **4部品なしで反例を足した場合（`../counterexamples`）と比べると、setAt、append、popBack は同じく正しく、insert が合成できるようになった点だけが違う。** setAt の式は、4部品なしの再帰式から `nthNext` の呼出しに変わった。
- この条件で5メソッドすべてが正しくなったのは、反例を足した C1 版だけである。反例はどれも失敗を見て選んだ開発用の例である。

## 限界

- 条件（`nthNextRef` を残すこと）も反例も、結果を見てから決めた。結果を見る前に固定した条件での評価ではない。
- 大規模な差分比較には反例を足していない（テストの入力が保存済みの評価ケースに固定されているため）。
- 時間：各メソッド2.2秒以下（`results.json` の `seconds`）。
