# 論文の5メソッド以外への適用（2026-11-19、未コミット）

実行前に決めた条件は `PREREGISTRATION.md`。主結果はその条件で1回だけ実行した `results.json` で、合成結果は `programs.md`（`node render.mjs`）。
結果を見たあとに行った確認は「開発用」として `dev/` に分けた。

## 主結果

部品は `nthNextRef` だけを残した一覧、アダプターは C1 版、予算は Kanon 経路の既定値。各メソッドに3件の実演を生成した。

| 構造 | メソッド | 評価用入力 | 位置を決める穴の式 |
| --- | --- | --- | --- |
| 単方向 | getAt(i) | **165/165** | `nthNext(this, i)` |
| 単方向 | setLast(v) | **30/30** | `this.next === null ? this : setLast_h0(this.next, v)` |
| 単方向 | removeAfter(i) | **108/108** | `nthNext(this, i)`、`nthNext(this, i + 2)` |
| 単方向 | popFront() | **27/27** | `this`、`this.next` |
| 単方向 | insertBeforeLast(x) | 3/27 | 値の符号で実演を見分ける分岐式 |
| 単方向 | setFirstWith(t, v) | 36/165 | `t >= 0` で実演を見分ける式 |
| 単方向 | swapFirstTwo() | **24/24** | `this`、`nthNext(this, 2)`、`this.next` |
| 双方向 | dllPushBack(x) | 合成失敗 | ヒープどうしの比較 `equal(nextHeap, prevHeap)` を含む式が選ばれ、翻訳できない |
| 双方向 | dllInsertAfter(i, x) | **90/90** | `nthNext(this, i + 1)`、`hole1.prev` |
| 双方向 | dllPopBack() | 2/18 | 値の符号で実演を見分ける分岐式 |
| 双方向 | dllPopFront() | **18/18** | `this`、`this.next` |
| 二分木 | addLeftmost(x) | 合成失敗 | 同上（`equal(leftHeap, rightHeap)`） |
| 二分木 | addRightmost(x) | 合成失敗 | 同上 |

13個中7個が、評価用入力すべてで参照と一致した。3個は全体検証を通ったが誤っており（実演に過適合）、3個は合成に失敗した。

## 見つかった問題

### バグ1（修正済み）：一つの尺度の探索がスタック溢れで落ちると、穴全体が失敗する

整数・真偽値の尺度は、整数を1ずつ減らす再帰も認める。実演の値が数千だと、その候補の評価が数千段の再帰になり、JS のスタックが溢れて `RangeError` が出る。アダプターはこれを穴全体の失敗としていたので、ほかの尺度で見つかった式まで捨てていた（開発用の setFirstWith で発生）。
`runtime/refsyn-escher-adapter.mjs` で、`RangeError` を出した尺度だけを「解なし」として飛ばすようにした。回帰テストを足し、修正を外すと失敗することを確かめた。修正後に主結果を流し直し、13個とも結果が変わらないことを確かめた（`dev/after-fix/`）。

### バグ2（未修正）：ヒープどうしを比べる式が選ばれ、翻訳で失敗する

部品 `equal` は型が多相で、escher-ts ではヒープ（オブジェクトやフィールドの配列）も値なので、`equal(nextHeap, prevHeap)` のような式が作れる。ポインタフィールドが二つあるクラスでは、ノード1個の実演でだけこの比較が真になり、「1件目の実演か」を安く見分ける条件として選ばれる。JS にはヒープがないので翻訳できず、穴の合成が失敗する。
`equal` を外すと dllPushBack は正しい再帰式になった（下の開発用の確認）。以前は `last_ptr` などの安い正解が先に見つかっていたので、表に出なかったと考えられる。

### 過適合：実演の値や形で実演を見分ける式が、再帰式より安い

- 値：insertBeforeLast と dllPopBack は `this.val >= 0`、`this.val + 2 === 0` のような条件で3件の実演を見分けた。setFirstWith は `t >= 0`（探す値の符号）で見分けた。実演の値に正負が混ざっていたため。
- 形：二分木では、`equal` を外し値を正の数にしても、`this.right.right !== null` のような木の形の条件で実演を見分ける分岐式になった。

どれも全体検証を通るので、採用前には検出されない。

## 開発用の確認（結果を見てから行った）

| メソッド | 主結果 | `equal` なし | 値を正の数に | 正の数・`equal` なし |
| --- | --- | --- | --- | --- |
| insertBeforeLast | 3/27 | 合成失敗 | **27/27** | **27/27** |
| setFirstWith | 36/165 | 36/165 | （値の誤り、下記） | — |
| dllPushBack | 合成失敗 | **20/20** | 合成失敗 | **20/20** |
| dllPopBack | 2/18 | 2/18 | **18/18** | **18/18** |
| addLeftmost | 合成失敗 | 18/30 | 合成失敗 | 18/30 |
| addRightmost | 合成失敗 | 9/30 | 合成失敗 | 9/30 |

正しかった7個は、どの条件でも正しいままだった。

- 値を正の数にすると、値への過適合（insertBeforeLast、dllPopBack）は消えた。得られた式は `nthNext(this, 2) === null ? this : rec(this.next)` の形の再帰式である。
- `equal` を外すと、dllPushBack は `this.next === null ? this : rec(this.next)` になった。
- 二分木は、どちらの対処でも形への過適合が残った。木の実演の作り方（深さ0、2、5で、反対側に枝を付けた）では、枝の有無で実演を見分けられてしまう。
- setFirstWith は値の比較に `equal` が要る。正の数の値で流し直したところ、`{next}` の尺度では `leInt(t, v)`（探す値と書き込む値の大小）で見分ける過適合の式になった。最初の正の数の組は、書き込む値と同じ値（902）を含んでいて書込みが0件になり、実演が対応付けられなかった。値を直して流し直したときにバグ1が見つかった。

## Kanon で記録した insertBeforeLast・dllPopBack（`kanon/`）

結果を見たあとで、主結果の実演と正の値の実演の両方を Kanon の画面で記録した。生成した要求も同じ実行ファイルで再送し、比べた。

| メソッド | 主結果の実演（Kanon） | 正の値の実演（Kanon） |
| --- | --- | --- |
| dllPopBack | 2/18（生成した要求と同じ過適合の式） | **18/18**（生成した要求と同じ再帰の式） |
| insertBeforeLast | HTTP 400（Kanon の要求の誤り） | HTTP 400（同じ） |

- dllPopBack は、編集・コード・評価結果が生成した要求と同じだった。反映後の実行の構造も正しかった。
- insertBeforeLast は、画面上の編集は生成した実演と同じだった。しかし Kanon が要求を作るときに、元の末尾ノードの ID を新しいノードの ID に書き換えた。そのため RefSyn が拒否した。
  - Kanon 側の ID の対応付けの問題で、RefSyn の合成能力の問題ではない。
  - ただし、Kanon の画面から insertBeforeLast を合成できないことは事実である。

## 論文の範囲について言えること

- 単方向リスト・双方向リストで、位置を `nthNextRef` で表せる操作（getAt、removeAfter、swapFirstTwo、dllInsertAfter）と、先頭だけを扱う操作（popFront、dllPopFront）は、3件の実演で正しく合成できた。末尾まで走査する setLast も正しい再帰式になった。
- 終端条件で止まる走査が要る操作は、実演の値や形によって過適合する。実演に値の正負が混ざる、木の枝の形が実演ごとに違う、といった普通の実演で起きる。「基底＋大きい例」という実演の選び方だけでは防げない。
- 二つ以上のポインタフィールドを持つ構造では、ヒープの比較という翻訳できない式が選ばれる問題がある（バグ2）。

## 限界

- 実演は参照の実装から生成した編集列で、Kanon の画面での記録ではない。例外は次の課題で、Kanon でも記録した。
  - swapFirstTwo（`../2026-11-19-restructuring-eval/kanon/`）
  - dllPushBack・addLeftmost・addRightmost の設計した実演（`../2026-11-19-pointer-structures/kanon/`）
  - insertBeforeLast・dllPopBack（`kanon/`）
- 各メソッド1回の実行で、実演の値と形は1通り（開発用の確認を除く）。
- 開発用の確認は結果を見てから選んだ。
