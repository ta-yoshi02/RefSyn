# 全状態変換PBEに MOLD と同じフィールド読取り部品を与えた再測定：実行前に決めたこと（2026-11-29）

この文書は、本実行の前に書いた。新しい課題で合成（探索）は一度も実行していない。
実行前に行ったのは、課題の生成（`make_tasks.mjs`）、各課題の部品一覧の確認、手書きの式の型・入出力例・コストの検査（`check_witnesses.mjs` → `witnesses.json`）だけである。
実行後に変えた点は、末尾の「変更記録」にだけ書く。

## 目的

論文の RQ3（全状態変換PBEとの比較）では、全状態変換PBEにフィールド読取り部品（`gOf` など）を与えず、代わりに `escher-ts` が自動で足す構成子・射影の部品（`new_Obj`、`Obj_f`、`Obj_g`）が含まれていた（`../2026-11-24-whole-state-baseline-current/PREREGISTRATION.md`）。
MOLD の穴にはフィールド読取り部品があり、構成子・射影はない。この差のため、論文では RQ3 の主張を「比較手法にフィールド読取り部品を与えない設定で」と限定している。
本記録では、この部品の差をなくした条件で全状態変換PBEを測り直し、限定を外せるかを確かめる。

## 条件

前回の2つの記録（論文の5メソッド：`../2026-11-24-whole-state-baseline-current/`、追加の4メソッド：`../2026-11-24-paper-four-more/whole-state/`）と、次の2つの設定以外はすべて同じにする。

| 設定 | 前回 | 今回 |
|---|---|---|
| `autoClassFieldComponents` | なし | `true`（クラス `Obj` のフィールド `f`・`g` から `fOf`・`hasF`・`gOf`・`hasG` を生成。MOLD の穴の `nextOf` などと同じ生成器で、同じ3引数） |
| `exposeClassComponents` | なし（既定で構成子・射影を追加） | `false`（`new_Obj`・`Obj_f`・`Obj_g` を外す） |

- 入出力例、ほかの部品（`head`、`tail`、`cons`、`nil`、`concat`、`insert`、`length`、`nthNextRef`、`storeAtRef`、`freshRefFromHeap`、`pairHeap`、基本部品、`escher-ts` が常に足す4部品）、再帰の設定（`refsynMeta`、`recursiveInvariantArgNames`）は前回のまま。
- 生成した課題の部品一覧（例：`setAt`）：`isNull, equal, and, or, not, isZero, isNonNeg, zero, inc, dec, head, tail, cons, nil, concat, insert, length, nthNextRef, pairHeap, storeAtRef, freshRefFromHeap, fOf, hasF, gOf, hasG, falseConst, trueConst, leInt, loadInt`。全11課題（W・WR とも）で `gOf` があり `new_Obj` がないことを確認した。
- 変種：W（再帰なし）、WR（MOLD の穴と同じ再帰の尺度）。前回と同じ。
- 予算：(a) maxCost 20・尺度ごとに 2 s・factor 3、(b) 32・15 s・3。前回と同じ。
- MOLD：前回と同じ要求（論文の5メソッドは `tests/recordings/<method>/request.json`、追加の4メソッドは `../2026-11-24-paper-four-more/requests/main/<method>.json`）。MOLD の条件は前回から変わらないが、同じ計算機・同じ時間帯の比較とするため同じ回で測る。
- 10ラウンド、1試行1プロセス、順に実行。側の順はラウンドごとに回す（`run_all.py`、前回の写し）。試行数は 10 × 2予算 × 3側 × 9メソッド = 540。
- 成功の定義は前回と同じ：全状態変換PBEはメソッドの成否判定に使う全課題（Pair、`prepend` と `popFront` は返り値も）で入出力例を満たす式が制限時間内に得られること。MOLD は全穴で式が得られ、採用前検査が `passed` であること。

## 固定したもの

実行前に照合し、前回の `pinned.json` と一致した。本実行中は `run_all.py` が毎試行の前に照合し、変われば止める。

| ファイル | sha256 の先頭 |
|---|---|
| `run_payload`（`target/debug/examples/run_payload` の写し） | `6c44dd5a0705db83` |
| `runtime/refsyn-escher-adapter.mjs` | `53be39fed2a08caf` |
| `src/escher_bridge.rs` | `603eff61d581a865` |
| `scripts/run_escher.js` | `66f65bce271c5d44` |
| `escher-ts` dist（全ファイルのハッシュの集約） | `d95bb6e2d4789654` |

RefSyn はブランチ `eval/nth-only-recursion-measures`（`9aea03c`、src・runtime は `06126d9` と同じ）。escher-ts は `4e7c4bc`。Node v22.17.0、Apple M2。計算機は測定専用ではない。

## 手書きの式（実行前、`witnesses.json`）

必要レベルは、if を含まない式ではコスト、if を含む式では「各部分のコストの最大値」と「総コストを3で割って切り上げた値」の大きい方（論文第6.5節の定義）。
1歩先の参照を `nthNextRef` に 1 を渡して求める形（前回の形）と、`gOf` で求める形を併記する。すべて型が合い、保存した入出力例をすべて満たす。

| メソッド | 式 | コスト | 必要レベル | 前回との違い |
|---|---|---:|---:|---|
| setAt | 一般 | 10 | 10 | なし |
| prepend | 一般／返り値 | 11／2 | 11／2 | なし |
| insert | 一般 | 24 | 24 | なし（1歩先を使わない） |
| append | 閉じたヒープのみ | 26 | 26 | なし |
| append | 再帰（`nth`／`gOf`） | 39／33 | 20／**18** | `gOf` で2下がる |
| popBack | 再帰（`nth`／`gOf`） | 31／29 | 12／12 | なし |
| popFront | 一般／返り値（`nth`／`gOf`） | 11／6・4 | 11／6・**4** | 返り値が2下がる |
| removeAfter | 一般 | 16 | 16 | なし |
| concat | 再帰（`nth`／`gOf`） | 25／21 | 11／**9** | `gOf` で2下がる |
| swapAfter | 一般 | 45 | 45 | なし（上限を超える） |

前回の比較で「既知の正解式が探索範囲に入るのに全状態変換PBEが解けなかった」とした3つの条件は、今回も手書きの式の必要レベルが上限以下である。

- `removeAfter`（16）：(a)・(b) とも
- `insert`（24）：(b) のみ
- 再帰を許した `append`（18）：(a)・(b) とも

## 予想

部品の数は前回とほぼ同じ（構成子・射影の3つを外し、読取り・判定の4つを足す）。`insert` と `removeAfter` の手書きの式は1歩先の参照を使わないので、部品の差は探索空間を少し変えるだけで、必要な式は変わらない。

- `setAt`（(b)）、`prepend`、`popFront`、`concat`、`popBack`（(b)）：前回と同じく成功する見込み。
- `insert`、`removeAfter`、`swapAfter`：前回と同じく、両方の変種・両方の予算で 0/10 の見込み。
- 再帰を許した `append`：必要レベルが 20 から 18 に下がるので、前回より成功しやすくなる。予想は立てにくい。(b) で成功する可能性がある。
- MOLD：前回と同じく全メソッド・両予算で 10/10。

## 結果の扱い（実行前に決めた、論文の直し方）

判定は前回と同じく、各メソッド・予算・変種で「10回中の成功回数」で行う。「全状態変換PBEが解けなかった」とは、その予算で W・WR とも 0/10 であることとする（再帰を許した `append` は WR だけで判定する。W では一般の式を表せないため）。

1. **`removeAfter`（(a)・(b)）、`insert`（(b)）、再帰を許した `append`（(a)・(b)）のすべてで、全状態変換PBEが今回も 0/10 の場合**：論文の表8を本記録の結果に置き換え、要旨・第1節・第6.5節・第6.7節・第7.1節・第9節の「比較手法にフィールド読取り部品を与えない設定で」という限定を外す。リスト部品などの状態表現に必要な部品の差は残るので、その旨は第6.5節に残す。
2. **上の条件の一部で、全状態変換PBEが1回以上成功した場合**：表8を本記録の結果に置き換え、成功した条件を「分解によって解けた合成」から外す。残った条件だけで RQ3 に答え、要旨・第1節・第6.7節・第7.1節・第9節の操作の列挙を直す。どの予算で外れたかを第6.5節に書く。
3. **上の条件のすべてで、全状態変換PBEが1回以上成功した場合**：RQ3 の問い「既知の正解式が探索範囲に入るのに全状態変換PBEが式を得られない操作があるか」への答えは「この条件では見つからなかった」になる。表8を置き換え、RQ3 の回答と研究上の問いへの答え、要旨・第1節・第7.1節・第9節を書き直す。前回の結果は、部品の差によって結果が変わった例として第6.5節で述べる。

どの場合も、前回の記録（部品の差がある条件）は残し、論文の主な結果は本記録とする。成功回数が1〜9回の条件は、時間に依存する結果として回数をそのまま報告する。

## 実行の手順

1. 本実行は1回だけ行う。結果を見てから条件・課題・予算・回数を変えない。
2. 合成器・アダプター・課題などが試行中に変わったら、`run_all.py` が止める。その場合は原因を記録し、止まった試行から同じ条件で再開する。
3. 実行環境の故障（プロセスの異常終了など、探索の結果でない失敗）が起きた試行は、記録したうえで、その試行だけを同じ条件でやり直す。

## ファイル

| ファイル | 内容 |
|---|---|
| `make_tasks.mjs` → `tasks.json`・`tasks_rec.json` | 2つの設定を変えた W・WR の課題（9メソッド・11課題） |
| `check_witnesses.mjs` → `witnesses.json` | 手書きの式の型・例・コスト・必要レベル |
| `run_baseline.mjs` | 全状態変換の1試行（前回の写し、`D` と `PROBLEMS` だけを変更） |
| `mold_runner.mjs`、`adapter_copy.mjs`・`adapter_copy.sha256` | 前回と同じもの |
| `run_all.py` | 本実行（前回の写し、`METHODS` と MOLD の要求の場所だけを変更） |
| `summarize.py` | 集計（前回の写し、`METHODS` だけを変更） |

## 変更記録

- 2026-11-30（実行後に判明。条件・結果は変えていない）：MOLD の穴の課題は `strictFieldAccess: true`（RefSyn の `pbe_problem.rs` が指定）であるのに、本記録の全状態変換PBEの課題では `strictFieldAccess` を指定しておらず、既定の `false` だった。この設定はフィールド読取り部品（`fOf`・`hasF`・`gOf`・`hasG`）の範囲外・`null` の読取りの扱いだけを変え、`false` では評価エラーの代わりに `null`（判定の部品では `false`）を返す。したがって、上の「条件」で「MOLD の穴の `nextOf` などと同じ生成器で、同じ3引数」と書いたフィールド読取り部品は、範囲外の扱いが MOLD と異なっていた。`popBack`（(a)）で得た式の `gOf(@thisRef, @nodeHeap, nil())` が `null` になるのはこの設定による。設定をそろえた再測定は `../2026-11-30-whole-state-field-readers-strict/` で行う。
