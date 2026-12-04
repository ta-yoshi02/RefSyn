# 全状態変換PBEの再実行：現在の部品集合（`nthNextRef` だけ）での MOLD との比較（2026-11-24、未コミット）

実行前に決めた条件は `PREREGISTRATION.md`。主結果はその条件で1回だけ実行したもの（`results.jsonl`、300試行、
2026-11-24 18:01〜18:23 JST）。結果を見たあとに決めたことはない（`dev/` もない）。

## 条件

- RefSyn HEAD `7fcebff` ＋未コミットの変更（C1 版アダプター sha256 `53be39fe…`、`escher_bridge.rs` の走査部品は `nthNextRef` だけ）、
  escher-ts `4e7c4bc`、`run_payload` sha256 `6c44dd5a…`、Node v22.17.0、Apple M2。固定したファイルは全試行で不変（`pinned.json`）。
- 実演：MOLD は `tests/recordings/<method>/request.json`、全状態変換は論文と同じ入出力例
  （`../2026-10-30-baseline-recheck/tasks_list.json`。両者の一致は `../2026-10-14-fresh-recording/baseline_spec_check.json`）。
- 全状態変換PBE（`make_tasks.mjs`）：論文の符号化（レシーバ・引数・オブジェクト列・値列・参照列 → `Pair[値列, 参照列]`、
  prepend の返り値は別問題）。部品は論文の一般部品（`head`・`tail`・`cons`・`nil`・`concat`・`insert`・`length`・
  `storeAtRef`・`freshRefFromHeap`・`pairHeap`、整数・真偽の部品）と、走査は **`nthNextRef` だけ**（`last_ptr`・`penultimateRef` を除外）。
  探索は MOLD の穴と同じ経路（アダプターの `synthesizeWithMeasures` の写し、`withoutHeapEquality` あり）。
  - **W**：再帰なし。
  - **WR**：MOLD の穴と同じ再帰の支援（尺度：`g` をたどって到達できる数、整数引数。ヒープは不変）。尺度ごとに制限時間いっぱい
    （アダプターの仕様）なので、整数引数のあるメソッドでは1問題の上限が制限時間の2倍になる。
- MOLD：`run_payload`（全体検証まで）。成功＝全穴で式が得られ全体検証 `passed`。
- 予算：(a) maxCost 20・尺度ごとに 2 s・factor 3（現在の既定値）、(b) 32・15 s・3（論文の比較条件。手書きの式の必要レベルは最大26なので32のまま）。
- 10ラウンド、1試行1プロセス、順に実行。側の順はラウンドごとに回した。負荷（1分平均）は 2.2〜7.9。計算機は測定専用ではない。

## 結果（10回中の成功回数、時間はプロセス内の合成時間の中央値）

| メソッド | 予算 | 全状態 W（再帰なし） | 全状態 WR（再帰あり） | MOLD |
| --- | --- | --- | --- | --- |
| setAt | (a) | ×　0/10（2.0 s で打切り） | 1/10（4.0 s） | ○ 10/10（15 ms） |
| setAt | (b) | ○ 10/10（2.6 s） | ○ 10/10（5.3 s） | ○ 10/10（14 ms） |
| append | (a) | × 0/10 | × 0/10 | ○ 10/10（246 ms） |
| append | (b) | × 0/10（15 s） | × 0/10（30 s） | ○ 10/10（242 ms） |
| prepend | (a) | ○ 10/10（261 ms） | ○ 10/10（481 ms） | ○ 10/10（4.6 ms） |
| prepend | (b) | ○ 10/10（252 ms） | ○ 10/10（457 ms） | ○ 10/10（4.7 ms） |
| insert | (a) | × 0/10 | × 0/10 | ○ 10/10（29 ms） |
| insert | (b) | × 0/10（15 s） | × 0/10（30 s） | ○ 10/10（27 ms） |
| popBack | (a) | × 0/10 | × 0/10 | ○ 10/10（20 ms） |
| popBack | (b) | ○ 10/10（4.0 s） | ○ 10/10（4.2 s） | ○ 10/10（19 ms） |

- 失敗はすべてタイムアウト（escher-ts の状態 `timeout`）。exhausted はなかった。詳細は `summary.json`。
- WR の setAt (a) の1回の成功は 3.8 s（2尺度の合計）で、制限ぎりぎりの時間依存の結果である。
- (b) の W は論文の表（setAt ○・append ×・prepend ○・insert ×・popBack ○）と同じ形になった。
  ただし論文の比較手法は `last_ptr`・`penultimateRef` と、ID による再帰の判定（`anyArgSmaller`）を持っていた。
- (a)（Kanon 経路の既定値）では、全状態変換は prepend だけが成功する。

### 得られた式（10回とも同じ）

| メソッド | 全状態変換（W・WR 共通） | MOLD |
| --- | --- | --- |
| setAt | `pairHeap(storeAtRef(@fHeap, nthNextRef(@thisRef, @nodeHeap, @gHeap, @arg0), @arg1), @gHeap)`（手書きの式と同じ、一般） | `nthNextRef(this, a)`、`b` |
| prepend | `pairHeap(insert(@fHeap, @arg0, @arg0), insert(@gHeap, @arg0, @thisRef))`（値を添字に使う過適合。以前の検査で 24/60）、返り値 `freshRefFromHeap(@nodeHeap)` | `x`、`this` |
| popBack | `if isNull(head(tail(tail(@gHeap)))) then … head(@gHeap) … else … head(tail(@gHeap)) …`（固定位置の過適合） | `isNull(nthNext(this,3)) ? this.next : nthNext(this,2)`（再帰なしの過適合。README of tests/recordings では 3/12） |
| append | なし | `isNull(nthNext(this,2)) ? this.next : rec(this.next)`（長さ1で例外、12/15） |
| insert | なし | `x`、`nthNext(this, i+1)`、`nthNext(this, i)`（一般） |

- WR は一度も再帰式を返さなかった（`recursive` はすべて false）。append・popBack の再帰の手書きの式は書けるが、制限内には見つからなかった。
- MOLD の append・popBack も、現在の部品集合では実演に合うだけの過適合の式である（`tests/recordings/README.md`）。
  成否（実演を満たす式が得られたか）は論文と同じ基準で、生成されたメソッドの正しさはこの実験では検査していない。

## 手書きの式（実行前、`witnesses.json`）

| メソッド | 式 | コスト | 必要レベル | 例 |
| --- | --- | ---: | ---: | --- |
| setAt | 上の式（一般） | 10 | 10 | 3/3 |
| prepend | 末尾への `insert` 2つ（一般）／返り値 `freshRefFromHeap` | 11／2 | 11／2 | 2/2 |
| insert | 論文の式／同値の短い式（一般） | 32／24 | 32／24 | 3/3 |
| append | 末尾を `nthNextRef(this, dec(length(nodeHeap)))` で（ヒープの全ノードがリスト上にあるときだけ正しい） | 36／短い式 26 | 26 | 3/3 |
| append（再帰） | `isNull(next) ? 末尾に追加 : self(next, …)`（一般） | 39 | 20 | 3/3 |
| popBack | 末尾直前を `dec(dec(length(nodeHeap)))` で | 18 | 18 | **1/2**（実演2に到達できないノード） |
| popBack | 位置1・2を分岐（過適合） | 43 | 17 | 2/2 |
| popBack（再帰） | `isNull(next.next) ? this.g := null : self(next, …)`（一般） | 31 | 12 | 2/2 |

コストは変数・定数・部品・if を各1とした数え方で、論文の式の値（10・11・2・32）を再現する。

- **除いた部品なしでは、append と popBack の一般の式は再帰なしで書けない**（リストの長さ＝到達できるノードの数を求める部品がない）。
  append は「ヒープの全ノードがリスト上」の仮定の式なら書け、popBack は過適合の式しか書けない。そのため WR を併せて実行した。
- 論文の「コスト上限32＝手書きの式の最大コスト（insert の32）」の insert の式は最短ではなく、同値の式は24で書ける。
- (a) の maxCost 20 では、W の insert（24）・append（26）の式はレベルの上限を超える。

## 扱わなかったもの

- **双方向リストの5メソッド**：出力が2成分の `Pair` なので `prev` 列を入れられず（3成分の組の部品と型が要る）、
  双方向版には固定の実演がなく入出力例を作り直す必要がある。既存の符号化ではそのまま扱えないため、実行前に除外した。
- 得られた式の実演外の入力での検査（過適合の程度）。prepend と popBack の全状態変換の式は、以前の検査で過適合と分かっている形と同じ。
- 値列・参照列を個別に解く補助課題。

## 注意

- PBE問題の数がメソッドと手法で違う（全状態変換は1問題、prepend だけ2問題。MOLD は穴の数：setAt 2、append 2、prepend 2、insert 3、popBack 1）。
- 時間：全状態変換はプロセス内の準備＋探索（全尺度の合計）、MOLD は穴ごとの準備＋探索＋翻訳の和。MOLD の `run_payload` 全体（全体検証を含む）は 0.1〜0.7 s（`results.jsonl` の `wall_ms`）。
- WR の時間上限は尺度の数に比例するので、W と同じ「1問題15 s」ではない（setAt・append・prepend・insert で30 s）。
- 状態の符号化を 11-04 の監査と同じ形にそろえた（`f: Ref[Int]`、オブジェクトに `f`・`g`）。W には影響しない見込みだが、論文の課題とは文字どおりには同じでない。
- 論文の比較手法は再帰を `anyArgSmaller`（参照 ID）で許していた。ここの W は再帰なし、WR は現在の MOLD と同じ尺度で、どちらも論文の設定とは異なる。
- 計算機は測定専用ではなく、他のセッションのサーバーが動いていた。タイムアウトに近い結果（WR setAt (a)）は負荷に左右されうる。

## ファイル

| ファイル | 内容 |
| --- | --- |
| `PREREGISTRATION.md` | 実行前の条件・予想・変更記録 |
| `make_tasks.mjs` → `tasks.json`・`tasks_rec.json` | W・WR の課題 |
| `prepare_adapter.mjs` → `adapter_copy.mjs`・`adapter_copy.sha256` | アダプターの写し（export を1行追加） |
| `check_witnesses.mjs` → `witnesses.json` | 手書きの式の型・例・コスト |
| `run_baseline.mjs` | 全状態変換の1試行 |
| `mold_runner.mjs` | MOLD 側のランナー（穴ごとの時間を記録する薄い包み） |
| `run_all.py` | 本実行（`results.jsonl`、`run.log`、`run_stdout.txt`、`pinned.json`、`raw/mold/`） |
| `summarize.py` → `summary.json`・`table.md` | 集計 |

再実行（このディレクトリで）：`node`系はリポジトリのルートから `node docs/…/make_tasks.mjs` などで、本実行は
`BIN=<run_payload の写し> ROUNDS=10 caffeinate -i python3 run_all.py`。
