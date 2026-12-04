# 単方向リストの4メソッドの追加評価：popFront・removeAfter・concat・swapAfter（2026-11-24、未コミット）

実行前に決めた条件は `PREREGISTRATION.md`（参照実装・前提条件・実演・評価用入力・手書きの式を、合成の前に記録）。主結果はその条件で1回だけ実行したもの。結果を見たあとに書いたことは「開発用」の節に分けた。

## 条件

- RefSyn HEAD `7fcebff` ＋未コミットの変更。走査部品は `nthNextRef` だけ、C1 版アダプター（sha256 `53be39fe…`）、穴の中の再帰は減少する尺度ごと。escher-ts `4e7c4bc` の dist。
- `run_payload` sha256 `6c44dd5a…` の写しを使い、サーバーは使わない。Node v22.17.0、Apple M2。計算機は測定専用ではない（C の負荷は1分平均 2.4〜27）。
- 予算は既定値（maxCost 20、尺度ごとに 2 s、searchSizeFactor 3）。C だけ (b) 32・15 s・3 も使う。
- 毎回の合成の前に、アダプター・ランナー・`escher_bridge.rs`・escher-ts dist・実行ファイルなどのハッシュを照合した。全実行で不変。
- 実演はすべて、参照実装の実行前後の差分から生成した編集列である。Kanon の画面での記録ではない。

## 参照実装（要点）

- popFront・removeAfter は `../2026-11-19-beyond-paper-five/` の定義のまま。
  - removeAfter は外したノードの `next` を **null にしない**。前提条件は i ≤ 長さ−3。
- concat：`last.next = other`。
- swapAfter：`a.next = c; b.next = c.next; c.next = b`。前提条件は i ≤ 長さ−3。

## A：主結果（各1回、`results-main.json`）

実演は1つのリストへの3回の呼出しで、Kanon のように状態をつなげた。

- popFront：長さ 4、3、2
- removeAfter：長さ7に i = 1、3、0
- swapAfter：長さ6に i = 0、2、1
- concat：受け手の長さ 1、4、6（長さ 3、2、1 のリストを順に連結）

| メソッド | 穴の式 | 全体検証 | 評価用入力 | 除外した入力 | 時間（run_payload 全体） |
| --- | --- | --- | --- | --- | --- |
| popFront | `this`、`this.next`（返り値） | passed 3/3 | **21/21** | 3/3 | 0.22 s |
| removeAfter | `nthNext(this,i)`、`nthNext(this,i+2)` | passed 3/3 | **87/87** | 21/45 | 0.13 s |
| concat | `this.next === null ? this : rec(this.next)`、`other` | passed 3/3 | **72/72** | 24/24 | 0.14 s |
| swapAfter | `nthNext(this,i)`、`nthNext(this,i+2)`、`hole0.next`、`hole1.next` | passed 3/3 | **87/87** | 24/45 | 0.15 s |

- 「除外した入力」は前提条件の外の入力で、主指標の N には含めない。
  - popFront：長さ1
  - removeAfter・swapAfter：i = 長さ−2、長さ−1
  - concat：other = null
- removeAfter と swapAfter の除外入力での不一致は、参照実装が例外を出す入力、または合成したメソッドが例外を出す入力である。
- Kanon での記録は行わなかった。Kanon の合成の送り先は `localhost:3030` に固定されており、そのポートは別のセッションのサーバーが使っていたためである。

## B：最小の実演の掃引（`results-sweep-*.json`、`sweep-table.md`）

1〜3項目のすべての組合せを試した。1項目に1件、別々のリストで実演した。

| メソッド（項目） | 正しくなった組合せ default／alt | 最小の組合せ（両方の値の組で同じ） |
| --- | --- | --- |
| popFront（長さ 2〜6） | 25/25／25/25 | どの1件でも十分 |
| removeAfter（長さ6、i 0〜3） | 6/14／6/14 | {0,2}、{0,3}、{1,2,3} |
| concat（受け手の長さ 1〜6、other は長さ2） | 11/41／11/41 | {1,6}、{1,2,3}、{1,2,4}、{1,2,5}、{1,3,4}、{1,3,5}、{1,4,5} |
| swapAfter（長さ6、i 0〜3） | 2/14／2/14 | {0,2}（ほかに {0,1,2}） |

- 失敗は、全体検証を通ったが評価用入力で誤る過適合である。
- swapAfter で添字3を含む6組は、操作グラフが同形でないとして拒否された。i = 3 では c が末尾なので、削除と追加の編集になる。
- 1回の合成は最大 0.43 s だった。
- removeAfter の境界の診断（i = 4、前提条件の外）：
  - {4} は passed で、評価用入力 0/87。
  - {1,4} と {0,2,4} は拒否された（操作グラフが同形でない）。
  - 値の組 default・alt の両方で同じ結果だった。
- 予想（removeAfter・swapAfter は添字2以上の1件で十分）は外れた。どちらも添字0の実演が要った。

## C：全状態変換PBE（`whole-state/`、10試行、`table.md`）

| メソッド | 予算 | W | WR | MOLD |
| --- | --- | --- | --- | --- |
| popFront | (a) | 10/10（197 ms） | 10/10（238 ms） | 10/10（7.4 ms） |
| popFront | (b) | 10/10（224 ms） | 10/10（214 ms） | 10/10（8.0 ms） |
| removeAfter | (a) | 0/10（2.0 s で打切り） | 0/10（4.0 s） | 10/10（37 ms） |
| removeAfter | (b) | 0/10（15 s） | 0/10（30 s） | 10/10（40 ms） |
| concat | (a) | 10/10（343 ms） | 10/10（351 ms） | 10/10（29 ms） |
| concat | (b) | 10/10（338 ms） | 10/10（367 ms） | 10/10（32 ms） |
| swapAfter | (a) | 0/10（2.0 s） | 0/10（4.0 s） | 10/10（45 ms） |
| swapAfter | (b) | 0/10（15 s） | 0/10（30 s） | 10/10（48 ms） |

- 括弧内はプロセス内の合成時間の中央値。失敗はすべてタイムアウトだった。
- MOLD の式は10回とも A と同じだった。

手書きの全状態変換の式（`whole-state/witnesses.json`）：

| メソッド | 式 | コスト | 必要レベル | 再帰 |
| --- | --- | ---: | ---: | --- |
| popFront | 状態の式 | 11 | 11 | 不要 |
| popFront | 返り値 | 6 | 6 | 不要 |
| removeAfter | 一般の式 | 16 | 16 | 不要 |
| swapAfter | 一般の式 | 45 | 45 | 不要。(a)・(b) とも上限を超える |
| concat | 再帰の式（WR） | 25 | 11 | 要る |

- concat は `nthNextRef` だけでは、再帰なしの一般の式が書けない。ヒープに other 側のリストも含まれるので、受け手のリストの長さが求められないためである。

W・WR が得た式（10回とも同じで、再帰は使っていない）：

- popFront：`pairHeap(F, tail(tail(tail(concat(G, tail(G))))))` と `head(G)`
- concat：`pairHeap(F, tail(storeAtRef(cons(this, G), other, other)))`

## 開発用（結果を見たあとで書いたこと。新たな合成はしていない）

C の W・WR が得た popFront と concat の式は、式を読む限り一般には正しくない。

- popFront の状態の式は、ヒープのノードが4個のときだけ正しい。
- concat の式は、other がヒープの並びで受け手の末尾のすぐ後ろにあるときだけ正しい。

実演外の入力では検査していない（事前の取り決めどおり）。

## 注意

- 実演は生成したもので、Kanon の画面での記録ではない。
- A・B は各1回の実行である。
- A の実演の値・順序は1通りだけ試した。
- 前提条件の外の入力は主指標から除いた。
- swapAfter の一般の式のコストは 45 で、(b) の上限 32 を超える。事前に 32 で固定すると決めて実行した。
- C の時間は負荷の影響を受けうる。終盤の負荷は最大 27 だった。
