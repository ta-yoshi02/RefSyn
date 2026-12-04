# 単方向リストの4メソッドの追加評価：実行前に決めたこと（2026-11-24、実行前に記録）

この文書は、対象の4メソッドを一度も合成する前に書いた（RefSyn・全状態変換PBEのどちらも）。合成の前に行ったのは次の確認だけである。

- 要求の生成（`gen.mjs`）が意図した編集列になること（`requests/main/` と掃引の数件を目で確認）。
- 比較器が参照実装どうしで全件一致すること（評価用入力・除外した入力の両方）。
- 全状態変換PBEの課題の生成（`whole-state/make_tasks.mjs`）、アダプターの写し（`whole-state/prepare_adapter.mjs`）、手書きの式の検査（`whole-state/check_witnesses.mjs` → `witnesses.json`、合成はしない）。

実行後に変えた点は、末尾の「変更記録」にだけ書く。結果を見てから行った実行は「開発用」として `dev/` に置き、主結果と分ける。

## 合成器の条件

- RefSyn：作業ツリー（HEAD `7fcebff` ＋未コミットの変更）をそのまま使う。
  - 部品は `src/escher_bridge.rs` の一覧で、走査部品は `nthNextRef` だけ（sha256 `603eff61…`）。
  - アダプターは C1 版（`runtime/refsyn-escher-adapter.mjs`、sha256 `53be39fe…`）。穴の中の再帰は、減少する尺度（`next` をたどって到達できる数、整数引数）ごとに試す。
  - ランナーは既定の `scripts/run_escher.js`（実験 C の MOLD 側だけ、時間を測る薄い包み `whole-state/mold_runner.mjs`）。
  - escher-ts `4e7c4bc` の `dist`（作り直さない。README・web の未コミットの変更には触れない）。
- 探索予算は既定値（`maxCost=20`、尺度ごとに `timeoutMs=2000`、`searchSizeFactor=3`）。`ESCHER_*`・`REFSYN_*` の環境変数は外す。
- 実行は `run_payload`（実演の読込みから全体検証まで）。2026-11-24 13:20 に作られた `target/debug/examples/run_payload`（sha256 `6c44dd5a…`、`../2026-11-24-dll-paper-five/` と同じ）の写しをセッションの一時ディレクトリに取り、それを使う。サーバー（ポート3030、別セッションが使用中）は使わない。
- 毎回の合成の前に、アダプター・`run_escher.js`・`escher_bridge.rs`・比較器・`whole-method-validation.mjs`・escher-ts の `dist` 全体・実行ファイルの写しのハッシュを開始時と比べ、変わっていたら止める（`run.py`、`whole-state/run_all.py`）。
- 実行は1つずつ順に行う。Node v22.17.0、Apple M2。計算機は測定専用ではない。

## 対象メソッドと参照実装（`programs.mjs`）

クラスは `Node { val, next }`（コンストラクタで `next` を null にする）。受け手は null でないノード。

| メソッド | 参照実装 | 前提条件 | 返り値 |
| --- | --- | --- | --- |
| `popFront()` | `const r = this.next; this.next = null; return r;` | 長さ ≥ 2 | 元の2番目のノード |
| `removeAfter(i)` | `let n = this; for (let k = 0; k < i; k += 1) n = n.next; n.next = n.next.next;` | 0 ≤ i ≤ 長さ − 3 | なし |
| `concat(other)` | `let n = this; while (n.next !== null) n = n.next; n.next = other;` | other は null でなく、受け手のリストと共有するノードがない | なし |
| `swapAfter(i)` | `let a = this; for (…i 回) a = a.next; const b = a.next; const c = b.next; a.next = c; b.next = c.next; c.next = b;` | 0 ≤ i ≤ 長さ − 3（b・c が null でない） | なし |

- popFront・removeAfter は `../2026-11-19-beyond-paper-five/programs.mjs` の定義を一字も変えずに使う（前提条件も同じ）。
- **removeAfter は外したノードの `next` を null にしない**（既存の参照実装のまま）。外したノードは元の次のノードを指したまま残る。比較器は入力から到達できる全オブジェクトを比べるので、外したノードの `next` も比較の対象になる。
- removeAfter の添字の意味は insert(i, x)（i 番目の後ろに挿入）と同じく、受け手を0番目として i 番目の**次の**ノードを外す。
- concat と swapAfter は新しく書いた。どちらもオブジェクトを作らない。concat の期待する穴の式は append と同じ形 `this.next === null ? this : rec(this.next)`（末尾）と `other`。
- swapAfter の i = 長さ − 3 では c が末尾なので、`b.next = null`（deleteEdge）と `c.next = b`（addEdge）になり、それ以外の i（editEdgeReference 3つ）と操作の種類が違う。前提条件の内側なので評価用入力に含める。

## 実験 A：主結果（各メソッド1回）

### 実演（`programs.mjs` の `mainScenario`、`requests/main/`）

利用者が Kanon で与えるような実演として、**1つのリストに対する2〜3回の呼出し**にする。各呼出しの事前状態は直前の呼出しの事後状態で、切り離されたノードも状態に残す（Kanon と同じ）。値は `tests/recordings` の Kanon の記録と同じ（39、27、53、89、46、60、18）。ID は `main-new1`… とする。

| メソッド | 実演 |
| --- | --- |
| popFront | 長さ4のリスト。前の呼出しの返り値に対して続けて呼ぶ：長さ4、3、2（2が基底） |
| removeAfter | 長さ7のリストに removeAfter(1)、removeAfter(3)、removeAfter(0)（呼出し時の長さ 7、6、5） |
| swapAfter | 長さ6のリストに swapAfter(0)、swapAfter(2)、swapAfter(1)（いずれも i < 長さ − 3） |
| concat | 長さ1の受け手（基底）に、別々のリスト（長さ3、2、1）を順に concat：呼出し時の受け手の長さ 1、4、6。3つのリストは最初から状態にある |

編集列は参照実装を実行した前後の差分から生成する（Kanon の画面での記録ではない）。規則は `../2026-11-19-beyond-paper-five/gen.mjs` と同じ。node の引数は Kanon と同じく `method_calls` では型 `Ptr` と ID、validation の case では `{ ref }` で表す。

### 記録・評価

- 穴の式、全体検証の結果、`run_payload` 全体の経過時間を記録する。
- 評価用入力（`refs/<method>.mjs`、`programs.mjs` の `heldOutCases`）は `../2026-11-18-recursion-check/paper-five/counterexamples/heldout.mjs` と同じ作り方：
  - 長さ 1、2、3、4、6、7、9、12。値の関数も同じ。
  - 受け手の周りの配置3通り：`head`（別名と中央のノードを根に持つ）、`interior`（受け手の前に2ノード）、`shared`（別のノードが中央を指し、切り離された2ノードのリストもある）。
  - 添字はすべての値（0〜長さ−1）を作り、前提条件を満たすものを評価用入力、満たさないものを除外した入力とする。
  - concat の other は3通り：1ノードの新しいリスト、3ノードの新しいリスト、別のリストの途中のノード（前に1ノードあり、その前のノードも根に持つ）。除外した入力は other = null。
- 入力の数：

| メソッド | 評価用入力 | 除外した入力（前提条件の外） |
| --- | ---: | ---: |
| popFront | 21 | 3（長さ1） |
| removeAfter | 87 | 45（i = 長さ−2、長さ−1） |
| concat | 72 | 24（other = null） |
| swapAfter | 87 | 45（i = 長さ−2、長さ−1） |

- 比較は `scripts/compare_with_reference.mjs`（到達できる全オブジェクトのフィールド、返り値、例外、オブジェクトの同一性）。
- 主指標：全体検証を通り、評価用入力すべてで参照と一致すること（n/N を報告）。除外した入力での一致は別に数え、主指標には入れない。

### Kanon での記録

行わない（実行前の判断）。Kanon は合成要求の送り先が `http://localhost:3030/synthesize` に固定されており（`Kanon/src/js/testize.js`）、ポート3030 は別のセッションのサーバーが使っている。そのサーバーを使うと、この実験の固定した実行ファイルと同じ条件であることを保証できない。

## 実験 B：最小の実演の掃引

`../2026-11-18-recursion-check/paper-five/demo-sweep/` と `../2026-11-24-dll-paper-five/` と同じ手順：

- 項目の集合の大きさ1〜3のすべての組合せ。1項目に1件、短い順（小さい添字順）、それぞれ別の新しいリスト。
- 実演 n（0から）のノード i の値は `VALS[(i + 3n) % 12]`、ID は `demo{n+1}-node{i}`。
- 値の組：`default` `[14, -8, 23, 0, 31, -5, 17, 42, 9, -12, 26, 3]`、`alt` `[101, 213, 307, 419, 523, 631, 743, 857, 911, 1019, 1123, 1237]`。
- 項目：

| メソッド | 項目 | 組合せの数 |
| --- | --- | ---: |
| popFront | 長さ 2〜6（前提条件の最小が2） | 25 |
| concat | 受け手の長さ 1〜6。other は毎回新しい長さ2のリスト（値は受け手の続き `VALS[(L + j + 3n) % 12]`、ID `demo{n+1}-other{j}`） | 41 |
| removeAfter | 長さ6のリストで添字 0〜3 | 14 |
| swapAfter | 長さ6のリストで添字 0〜3（3 は c が末尾で操作の種類が違う。そのまま含める） | 14 |

- removeAfter の添字4（長さ6で i = 長さ−2）は、既存の定義の前提条件（i ≤ 長さ−3）の外なので掃引に含めない。代わりに境界の診断として {4}、{1,4}、{0,2,4} を値の組ごとに1回ずつ合成する（`MODE=diag`）。どの段階で失敗するか、または評価用入力・除外した入力でどうなるかを記録する。
- 合計：94 × 2 = 188回、診断 3 × 2 = 6回。各1回。
- 報告：メソッドと値の組ごとに、評価用入力すべてで参照と一致した組合せと、そのうち包含で最小のもの。失敗した組合せは段階（拒否・探索の失敗・全体検証の失敗・過適合）だけを記録し、過適合の原因は分析しない。

## 実験 C：全状態変換PBEとの比較

`../2026-11-24-whole-state-baseline-current/` の手順をそのまま使う（スクリプトはそこからの写しで、変えたのはパス・メソッド名・要求の場所だけ。`whole-state/`）。

- 実演：実験 A と同じ `requests/main/<method>.json`。全状態変換の入出力例は、その validation case の事前状態と、参照実装を実行した事後状態から作る（`whole-state/make_tasks.mjs`）。
  - 入力：`thisRef`、`nodeHeap`、`fHeap`（val の列）、`gHeap`（next の列）、`arg0`（removeAfter・swapAfter は Int、concat は `Ref[Object[Obj]]`）。ヒープの順は要求の objects の順。
  - 出力：`Pair[List[Int], List[Ref]]`。popFront の返り値は別の PBE 問題。
  - 部品：既存の課題（append の Pair 課題、prepend の返り値課題）の一覧をそのまま使う。走査は `nthNextRef` だけ。
- 変種：W（再帰なし）、WR（MOLD の穴と同じ尺度で自分自身を再帰呼出し、ヒープ引数は不変）。
- 予算：(a) 20・尺度ごとに 2 s・factor 3、(b) 32・15 s・3。
- MOLD 側：同じ要求を `run_payload` で、同じ予算（(b) は `ESCHER_TS_*` で与える）。
- 10ラウンド、1試行1プロセス、側の順はラウンドごとに回す。成功の定義：必要な PBE 問題（MOLD はすべての穴、全状態変換は Pair と popFront の返り値）のすべてで、実演を満たす式が制限内に得られ、MOLD は全体検証も passed。得られた式の一般性は C では検査しない（式は記録する）。

### 手書きの全状態変換の式（実行前に確認済み、`whole-state/witnesses.json`）

コストの数え方は既存の実験と同じ（変数・定数・部品の適用・if を各1）。null は `nthNextRef(this, length(nodeHeap))` で作る。

| メソッド | 式 | コスト | 必要レベル | 実演を満たす | 再帰 |
| --- | --- | ---: | ---: | --- | --- |
| popFront（状態） | `pairHeap(F, storeAtRef(G, this, null))` | 11 | 11 | 3/3 | 不要 |
| popFront（返り値） | `nthNextRef(this, 1)` | 6 | 6 | 3/3 | 不要 |
| removeAfter | `pairHeap(F, storeAtRef(G, nth(this,i), nth(this,i+2)))` | 16 | 16 | 3/3 | 不要 |
| swapAfter | `storeAtRef` 3段（a→c、b→n_{i+3}、c→b） | 45 | 45 | 3/3 | 不要（ただし (a)(b) とも上限を超える） |
| concat（再帰、WR） | `isNull(next) ? pairHeap(F, storeAtRef(G, this, other)) : self(next, …, other)` | 25 | 11 | 3/3 | 要る |
| concat（参考、過適合） | 実演の受け手の長さ（1、4、6）で分岐 | 57 | 15 | 3/3 | — |

- **concat は `nthNextRef` だけでは再帰なしの一般の式が書けない。** 受け手の末尾には受け手のリストの長さが要るが、ヒープには other 側のリストもあるので `length(nodeHeap)` から求められない。
- **swapAfter の一般の式は 45 で、(b) の上限 32 も超える。** 論文の条件 (b)「32、または手書きの式の最大コストがそれより高ければその値」には従わず、既存の実験と同じ 32 に固定する（4メソッドで予算を変えないため）。この点は結果とともに報告する。

## 予想（実行前、解釈のため）

- A：popFront・removeAfter は beyond-paper-five と同じく正しくなる。swapAfter は位置が `nthNext(this, i)`・`i+1`・`i+2` で表せるので正しくなる。concat は基底（長さ1）と長さ4・6を含むので、append と同じ再帰式になると予想するが、`nthNext` の分岐式に過適合する可能性もある。
- B：removeAfter・swapAfter は setAt・insert と同じく添字2以上の1件で十分。popFront はどの1件でも十分（走査がない）。concat は append と同じく長さ1と長さの異なる2件が要る。swapAfter の添字3を含む組合せは操作の種類が違うので拒否されるかもしれない。
- C：W は popFront・removeAfter で成功しうる（11、16）。swapAfter は上限外で失敗。concat は W では一般の式がなく、WR でも (a) では難しい。

## 変更記録

- 2026-11-24 18:54（A）、18:54〜18:55（B と診断、194回）、18:56〜19:17（C、240試行）に、上の条件のまま各1回だけ実行した。条件・入力・参照実装・スクリプトは変えていない。固定したファイルのハッシュは全実行で不変だった（`results-*.json` の `pinned`、`whole-state/pinned.json`）。
- 実行後に `analyze.py`（B の集計だけ）を足した。
- C の `run_all.py` は既存の実験の写しのため、固定するファイルに `whole-method-validation.mjs` と比較器を含まない（A・B の `run.py` は含む）。
- 結果を見たあとの確認（開発用）は README の「開発用」の節に書いた。新たな合成は行っていない。
