# フィールド読取り部品の範囲外の扱いもそろえた全状態変換PBEの再測定：実行前に決めたこと（2026-11-30）

この文書は、本実行の前に書いた。新しい課題で合成（探索）は一度も実行していない。
実行前に行ったのは、課題の生成（`make_tasks.mjs`）、手書きの式の検査（`check_witnesses.mjs` → `witnesses.json`）、および前回 `popBack` で得られた式が新しい課題の入出力例を満たすかの確認（下記）だけである。
実行後に変えた点は、末尾の「変更記録」にだけ書く。

## 目的と経緯

前回（`../2026-11-29-whole-state-field-readers/`）は、全状態変換PBEに MOLD の穴と同じフィールド読取り部品を与え、構成子・射影の部品を外して、部品集合をそろえたつもりだった。
しかし実行後、MOLD の穴の課題が `strictFieldAccess: true`（RefSyn の `src/pbe_problem.rs` が指定）であるのに対し、前回の全状態変換PBEの課題は `strictFieldAccess` を指定しておらず既定の `false` だったことが分かった（前回の `PREREGISTRATION.md` の変更記録）。
この設定は escher-ts のフィールド読取り部品（`fOf`・`hasF`・`gOf`・`hasG`）だけに効き、`false` では範囲外の参照や `null` の読取りが評価エラーでなく `null`（判定の部品では `false`）を返す（`external/escher-ts/src/components/user-friendly-json.ts` の `strict`）。
本記録では、この設定も MOLD と同じ `true` にそろえて測り直す。

## 条件

前回の課題と比べて、`strictFieldAccess: true` を加えることだけを変える。ほかはすべて前回と同じ。

| 設定 | 2026-11-24（前々回） | 2026-11-29（前回） | 今回 |
|---|---|---|---|
| `autoClassFieldComponents` | なし | `true` | `true` |
| `exposeClassComponents` | なし（構成子・射影あり） | `false` | `false` |
| `strictFieldAccess` | なし（既定 `false`。フィールド読取り部品がないので無関係） | なし（既定 `false`） | **`true`**（MOLD の穴と同じ） |

- 全11課題（W・WR とも）に `"strictFieldAccess": true` が入っていることを確認した。
- 入出力例、部品、変種（W・WR）、予算（(a) 20・2 s・3、(b) 32・15 s・3）、MOLD の要求、10ラウンド、側の順、成功の定義、試行数（540）は前回と同じ。手順のスクリプト（`run_baseline.mjs`、`run_all.py`、`summarize.py`、`mold_runner.mjs`、`adapter_copy.mjs`）は前回の写しで、記録の場所を表すパスだけを変えた。

## 固定したもの

実行前に照合し、前回・前々回と一致した。本実行中は `run_all.py` が毎試行の前に照合し、変われば止める。

| ファイル | sha256 の先頭 |
|---|---|
| `run_payload`（前回と同じ写し） | `6c44dd5a0705db83` |
| `runtime/refsyn-escher-adapter.mjs` | `53be39fed2a08caf` |
| `src/escher_bridge.rs` | `603eff61d581a865` |
| `scripts/run_escher.js` | `66f65bce271c5d44` |

RefSyn はブランチ `eval/nth-only-recursion-measures`（`9aea03c`）、escher-ts は `4e7c4bc`。Node v22.17.0、Apple M2。計算機は測定専用ではない。

## 手書きの式（実行前、`witnesses.json`）

`strictFieldAccess: true` の課題で検査し直した。16式すべてが型に合い、保存した入出力例をすべて満たし、コストと必要レベルは前回と同じだった（再帰を許した `append` は `gOf` の形でコスト33・必要レベル18、`insert` 24、`removeAfter` 16、`swapAfter` 45 など）。

## 実行前の確認：前回の `popBack` の式

前回 (a) で得られた `popBack` の式（else 側の `null` を `gOf(@thisRef, @nodeHeap, nil())` で作るもの）を新しい課題の入出力例で評価すると、2例のうち1例を満たさなかった（前回の課題では2例とも満たした）。`strictFieldAccess: true` ではこの読取りが評価エラーになるためである。

## 予想

- `insert`、`removeAfter`、`swapAfter`、再帰を許した `append`：前回と同じく 0/10。範囲外の読取りがエラーになる分、観測的等価類はむしろ少し減るので、成否は変わらない見込み。
- `popBack`（(a)）：前回の式は使えないので、前々回と同じく 0/10 に戻る見込み。(b) は `head(tail(tail(tail(g))))` で `null` を作る前々回の式で成功する見込み。
- `setAt`、`prepend`、`popFront`、`concat`：前回と同じく成功する見込み（`setAt` の (a) は時間しだい）。
- MOLD：前回と同じく全試行で成功。

## 結果の扱い（実行前に決めた、論文の直し方）

判定は前回と同じ。「全状態変換PBEが解けなかった」とは、その予算で W・WR とも 0/10 であること（再帰を許した `append` は WR だけで判定）。

1. **`removeAfter`（(a)・(b)）、`insert`（(b)）、再帰を許した `append`（(a)・(b)）のすべてで 0/10 の場合**：論文の表8と第6.5節の数値を本記録の結果に置き換える。第6.5節の部品の説明に、フィールド読取り部品の範囲外の扱い（`strictFieldAccess`）も MOLD と同じにしたことを書く。RQ3 の主張は前回の書き換え（限定を外したもの）のまま維持する。
2. **一部で1回以上成功した場合**：表8を置き換え、成功した条件を RQ3 の主張から外す。要旨・第1節・第6.7節・第7.1節・第9節の操作の列挙を直す。
3. **すべてで1回以上成功した場合**：RQ3 の答えは「この条件では見つからなかった」になる。RQ3 の回答と研究上の問いへの答え、要旨・第1節・第7.1節・第9節を書き直す。

どの場合も、前回（`strictFieldAccess` の差があった回）と前々回（フィールド読取り部品がなかった回）の記録は残し、論文の主な結果は本記録とする。

また、全状態変換PBEが得た式を、`../2026-11-29-whole-state-heldout/heldout_eval.mjs` と同じ手順で評価入力で検査し、論文第6.5節の検査結果を本記録の式で更新する（式が前回と同じなら結果も同じ）。

## 実行の手順

1. 本実行は1回だけ行う。結果を見てから条件・課題・予算・回数を変えない。
2. 固定したファイルが試行中に変わったら `run_all.py` が止める。その場合は原因を記録し、止まった試行から同じ条件で再開する。
3. 実行環境の故障（探索の結果でない失敗）が起きた試行は、記録したうえで、その試行だけを同じ条件でやり直す。

## 変更記録

（実行後に変えた点があれば、ここにだけ書く。）
