# 操作の種類を広げた実験（2026-11-19、未コミット）

実行前に決めた条件は `PREREGISTRATION.md` に、主結果は `runs/factor3/results.json` と `runs/factor1/results.json` にある。
結果を見たあとで行った確認は「開発用」として `dev/` に分けた。

## 0. 前提として直したこと：`equal` がヒープを比べる

- **修正前（`equal-before/`）：** dllPushBack、addLeftmost、addRightmost の穴に、次の式が選ばれていた。
  ```
  if equal(@nextHeap, @prevHeap) then @thisRef else if … nthNextRef(@thisRef, …, inc×6) else nthNextRef(@thisRef, …, inc×3)
  ```
  翻訳は `heap variable 'nextHeap' cannot appear directly in generated JS` で失敗した。翻訳に失敗すると式が捨てられていたので、失敗しても式（`rendered`）を返すようにしてから保存した。
- **修正（`runtime/refsyn-escher-adapter.mjs` の `withoutHeapEquality`）：** `equal` の引数がヒープ（配列）なら誤り値を返す。整数・真偽値・参照の比較はそのまま残す。
- **テスト（`runtime/refsyn-escher-adapter-equality.test.mjs`）：** 保存した dllPushBack の穴でヒープの比較が選ばれないこと（修正前は失敗）と、整数・参照・真偽値の比較が残ることを確かめる。修正後、同じ穴は `if isNull(this.next) then this else rec(this.next)` になった。

## 1. 主結果（第一陣、同じ実演・部品・予算で factor 3 と 1）

評価用入力での一致数を示す。「—」は穴の合成に失敗し、全体検証を通らなかったもの。

| 課題 | 調べた能力 | factor 3 | factor 1 |
|---|---|---|---|
| rotateRight（Kanon、3件） | 組替え、入れ子の読取り、返り値 | **26/26** | **26/26** |
| rotateRight（Kanon、4件） | 同上 | **26/26** | **26/26** |
| rotateLeft（Kanon） | 同上 | **23/23** | **23/23** |
| swapChildren（Kanon） | 二つの参照の交換 | **42/42** | **42/42** |
| insertAfter（Kanon、双方向） | 生成と4本の張替え | **28/28** | **28/28** |
| unlink（Kanon、双方向） | 前後の張替え | **21/21** | **21/21** |
| union（Kanon、Union-Find） | 条件でオブジェクトを選ぶ | 18/24 | **24/24** |
| moveToFront(i) | 生成なしでノードの位置を変える | **56/56** | **56/56** |
| remove(node) | 同一性で前のノードを探す＋張替え | **72/72** | —（時間切れ、2.0秒） |
| unlinkAfter(prev)（対照） | 同じ張替えで、探索なし | **72/72** | **72/72** |
| bstGet(k) | 値の比較で二つのフィールドのどちらへ再帰するかを選ぶ | 36/122 | —（時間切れ、尺度4つで8.1秒） |

穴の式（factor 3。factor 1 も、union・remove・bstGet 以外は同じ式）：

| 課題 | 穴の式 |
|---|---|
| rotateRight | `this`、`this.left.right`、`this.left` |
| rotateLeft | `this`、`this.right.left`、`this.right` |
| swapChildren | `this`、`this.right`、`this.left` |
| insertAfter | `x`、`this`、`this.next` |
| unlink | `this.prev`、`this.next` |
| moveToFront | `nthNext(this, i-1)`、`nthNext(this, i+1)`、`hole0.next`、`this` |
| remove | `node === this.next ? this : rec(this.next, node)`、`node.next`、`node` |
| unlinkAfter | `prev`、`nthNext(prev, 2)`、`prev.next` |
| union（f3） | `rank(this) == 0 ? this : (rank(other) − 2 == 0 ? this : other)` |
| union（f1） | `rank(this) ≤ rank(other) ? this : other` |
| bstGet（f3） | `k > val ? this.right.left : (this.left.left === null ? this : rec(this.left).left)` |

全体の合成結果は `runs/factor*/<課題>/composed.js` に、穴ごとの時間は `hole_times.jsonl` にある。

### 読み取れること

- **構造の組替え：** 回転・交換・移動・切離しは、すべて正しく合成された（11課題中8課題が両条件で全件一致）。
  - 生成も削除もせず、既存のノードの同一性を保ったまま位置を変える操作が、雛形と穴の分担で組み立てられた。
  - moveToFront では、後続の穴 `hole0.next` が呼出し前の状態を読み、書込みの影響を受けていない。全ての穴を書込みの前に評価する順序によるもので、評価用入力の56件で確かめた。
- **以前の過適合の原因：** 回転の記録は、10月の時点では旧部品（`last_ptr`、`penultimateRef`）を使った過適合の式になっていた。今回は factor 3 のままで意図した式になった。違いは部品の一覧である。今回の設定では、factor はこれらの結果に関係しなかった。
- **探索の合成：**
  - remove は、同一性で止まる再帰を factor 3 で29ミリ秒で見つけた。factor 1 では2秒の予算を使い切った。
  - unlinkAfter（前のノードを引数で受け取る）は両条件で成功した。探索を除けば、張替えの組立ては両条件とも問題ない。
- **factor：** 一方的に良いわけではない。
  - factor 1 は union を正しくした。
  - factor 3 は remove を成功させた。factor 1 では予算内に届かなかった。
  - それ以外の8課題では、式も結果も同じだった。
- **bstGet：**
  - factor 3 では、実演の木の形で見分ける再帰付きの分岐式が返った（36/122）。
  - 意図した式は次の性質を持つ（`probes/bstget-result.json`）。
    - 大きさは39。構成する項は条件 `k == val`・`k ≤ val` が8、再帰呼出しが10。
    - `{left, right}` の尺度で受理され、翻訳でき、評価用入力で 122/122 だった。
  - **障害は分類5（探索予算）で、表現・尺度・翻訳ではない。** ただし予算の効き方は factor で違う。
    - `maxCost` は列挙のレベル L の上限で、構成する項の大きさを L 以下に制限する。分岐式全体の大きさは `searchSizeFactor × L` 以下である（`synthesizer.ts` の `searchMin(config.searchSizeFactor * level, …)`、`goal-search.ts` の `maxCompCost`）。式全体が `maxCost` を超えること自体は妨げにならない。
    - factor 3 では、手で組んだ意図した式について、予算上の必要条件 L ≥ max(10, ⌈39/3⌉) = 13 が `maxCost=20` の範囲内で満たされる。L が13に達すれば必ず列挙・発見されるとは言えない（候補の枝刈りや探索の手順は確かめていない）。主結果では、それより先に小さい過適合の式が返った。
    - factor 1 では、この手で組んだ大きさ39の式は L ≥ 39 を要し、`maxCost=20` の予算に入らない。もっと小さい同等の式がないことは示していないので、「bstGet が factor 1 で構造上合成できない」とは言わない。

### Kanon で記録した remove・bstGet（`kanon/`）

結果を見たあとで、remove と bstGet の実演を Kanon の画面で記録した。どちらも、生成した実演と同じ操作列から同じコードが合成された。

- remove：72/72。反映後の実行の構造も正しかった。
- bstGet：主結果と同じ過適合の式で 36/122。Kanon で記録しても結果は変わらなかった。

## 2. 前提条件と境界

結果は、`PREREGISTRATION.md` の表の前提条件のもとでのものである。境界の入力（moveToFront の i=1 と i=長さ−1、remove と unlinkAfter の末尾）は、1件目の実演と同型でない操作グラフになり、HTTP 400 で拒否された（`boundary/`）。

- **i=1：** 頂点が3つに減る（前のノードが受け手そのものになる）。
- **末尾：** null への書込みになるか、書込みが1つ減る。

したがって、これらは一般の move や remove の合成ではない。内側の位置での操作として報告する。回転でも、内側の部分木が空の場合は同じ理由で別の雛形になる（実行はしていない）。

## 3. 小さな受理確認（`probes/`、探索なし）

`PREREGISTRATION.md` に表がある。要点は次のとおり。

- **Union-Find の root(other)：**
  - 表現でき、翻訳もできる。障害は尺度で、尺度は受け手が減ることしか見ない。
  - 受け手を other 側に移す式は、二つの木の深さの関係によって受理されたりされなかったりする。
  - 探索は、実演に過適合した固定の深さの式を返し、全体検証も通った。
- **循環：**
  - 根が自己ループの木は受理される。
  - `next` だけの循環リストで「target の手前で止まる」再帰は、どの尺度でも受理されない。
  - 整数の引数を回数として減らす式は、その引数が距離の上限になっている場合だけ受理される。cSetBefore の v は書き込む値なので、受理されても意味として誤りである。
  - 探索は、この v の大きさ（2000〜2002）を使って循環を何周も回る `nthNext(this, v±1)` を返した。値の設計が悪い実演への過適合の例である。

## 4. 開発用（結果を見たあとで行った確認）

実演の追加は bstGet だけで、1回、2件。評価用入力は変えていない。結果は `dev/results.json` にある。

| 実行 | 変更点 | 結果 | 穴の時間 |
|---|---|---|---|
| bstGet、6件、factor 3 | 実演を2件追加（右左右の深さ3、左右右左の深さ4）。主結果の式が形で見分けていた経路を崩すため | 予算内に見つからず | 6.0秒 |
| bstGet、6件、factor 1 | 同上 | 予算内に見つからず | 8.0秒 |
| bstGet、`maxCost=40`、尺度ごとに30秒、factor 3 | 予算だけ（実演は主結果と同じ） | 主結果と同じ過適合の式（36/122） | 33秒 |
| bstGet、同上、factor 1 | 同上 | RefSyn の外側の打切り（60秒）で止まった | — |
| remove、尺度ごとに15秒、factor 1 | 予算だけ | **72/72**（主結果と同じ再帰式） | 2.15秒 |

- **bstGet：**
  - 実演を足すと過適合の式は消えるが、意図した式（大きさ39）には予算内で届かない。
  - 予算を増やしても、factor 3 は先に見つかる小さい過適合の式を返す。
  - 実演でも予算でも、今回試した範囲では解決しなかった。factor 1 では手で組んだ意図した式が `maxCost=20` の予算に入らない。factor 3 では予算上の必要条件は満たすが、試した時間（尺度ごとに2秒と30秒）では、先に見つかる過適合の式か、時間切れになった。
- **remove（factor 1）：** 2秒の予算を0.15秒超えただけだった。factor 1 の失敗は僅差の時間切れで、届かない式ではない。

## 限界

- 新しく作った課題（moveToFront、remove、unlinkAfter、bstGet）の実演は、参照の実装から生成した編集列で、Kanon の画面で記録したものではない。Kanon で記録した既存の7件は、リクエストを変更していない。
- 各条件1回の実行である。時間切れの判定は、穴の時間が尺度ごとの予算（2秒）に達したことから推定した。
- 受理確認の尺度は、アダプターの比較関数をプローブにコピーしたもので確かめた（JS 側の検査はアダプターのコードそのもの）。プローブでは、ポインタフィールド全体の集合と整数の尺度だけを試した。
