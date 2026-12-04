# フィールド読取り部品の範囲外の扱いもそろえた全状態変換PBEの再測定（2026-11-30、未コミット）

実行前に決めた条件・予想・結果の扱いは `PREREGISTRATION.md`。主結果はその条件で1回だけ実行したもの（`results.jsonl`、540試行、11:35〜12:15）。結果を見たあとに条件を変えたことはない。

## 条件（前回からの違い）

前回（`../2026-11-29-whole-state-field-readers/`）の全状態変換PBEの課題に、`strictFieldAccess: true` を加えた。これで、フィールド読取り部品の生成（`autoClassFieldComponents: true`）、構成子・射影の除去（`exposeClassComponents: false`）、範囲外・`null` の読取りを評価エラーにする設定（`strictFieldAccess: true`）の3つが、MOLD の穴の課題（RefSyn の `src/pbe_problem.rs`）と同じになった。両手法で残る部品の差は、状態を列として扱い更新するための部品（`head`、`tail`、`cons`、`nil`、`concat`、`insert`、`length`、`storeAtRef`、`freshRefFromHeap`、`pairHeap`）だけである。

ほかの条件は前回と同じ。固定したファイルのハッシュ（`pinned.json`）は前回と一致し、実行中も変わらなかった。負荷（1分平均）は中央値 3.9、範囲 2.1〜38.9 で、540試行のうち103試行は 10 を超えていた（macOS の XProtect の検査が並行して動いていた）。計算機は測定専用ではない。

## 結果（10回中の成功回数、括弧内はプロセス内の合成時間の中央値）

| メソッド | 予算 | 全状態 W（再帰なし） | 全状態 WR（再帰あり） | MOLD |
| --- | --- | --- | --- | --- |
| setAt | (a) | 2/10（2.0 s） | 2/10（4.0 s） | 10/10（14 ms） |
| setAt | (b) | 10/10（2.5 s） | 10/10（5.3 s） | 10/10（14 ms） |
| append | (a) | 0/10 | 0/10 | 10/10（231 ms） |
| append | (b) | 0/10（15 s） | 0/10（30 s） | 10/10（230 ms） |
| prepend | (a) | 10/10（250 ms） | 10/10（468 ms） | 10/10（4.4 ms） |
| prepend | (b) | 10/10（254 ms） | 10/10（454 ms） | 10/10（4.5 ms） |
| insert | (a) | 0/10 | 0/10 | 10/10（29 ms） |
| insert | (b) | 0/10（15 s） | 0/10（30 s） | 10/10（26 ms） |
| popBack | (a) | 0/10 | 0/10 | 10/10（19 ms） |
| popBack | (b) | 10/10（3.1 s） | 10/10（2.7 s） | 10/10（19 ms） |
| popFront | (a) | 10/10（183 ms） | 10/10（188 ms） | 10/10（6.9 ms） |
| popFront | (b) | 10/10（186 ms） | 10/10（195 ms） | 10/10（6.8 ms） |
| removeAfter | (a) | 0/10 | 0/10 | 10/10（35 ms） |
| removeAfter | (b) | 0/10（15 s） | 0/10（30 s） | 10/10（35 ms） |
| concat | (a) | 10/10（303 ms） | 10/10（325 ms） | 10/10（28 ms） |
| concat | (b) | 10/10（294 ms） | 10/10（353 ms） | 10/10（30 ms） |
| swapAfter | (a) | 0/10 | 0/10 | 10/10（41 ms） |
| swapAfter | (b) | 0/10（15 s） | 0/10（30 s） | 10/10（41 ms） |

- 全状態変換PBEの失敗は196問題すべてタイムアウト。再帰式は一度も返さなかった。
- MOLD は全試行で成功した。`run_payload` 全体（採用前検査を含む）の最大は 0.84 s。

### 得られた式（予算・変種によらず同じ）

- setAt：`pairHeap(storeAtRef(@fHeap, nthNextRef(@thisRef, @nodeHeap, @gHeap, @arg0), @arg1), @gHeap)`（一般）
- prepend：`pairHeap(insert(@fHeap, @arg0, @arg0), insert(@gHeap, @arg0, @thisRef))`、返り値 `freshRefFromHeap(@nodeHeap)`
- popBack（(b) のみ）：`if isNull(head(tail(tail(@gHeap)))) then … head(@gHeap) … head(tail(tail(@gHeap))) … else … head(tail(@gHeap)) … head(tail(tail(tail(@gHeap)))) …`（2026-11-24 の (b) と同じ式。else 側の `null` を `g[3]` で作る）
- popFront：`pairHeap(@fHeap, tail(tail(tail(concat(@gHeap, tail(@gHeap))))))`、返り値 `head(@gHeap)`
- concat：`pairHeap(@fHeap, tail(storeAtRef(cons(@thisRef, @gHeap), @arg0, @arg0)))`

これらはすべて `../2026-11-29-whole-state-heldout/` で評価入力での検査を済ませた式と同じである（popBack は同記録の「前回」の式）。評価入力での一致は、setAt 132/132、prepend 19/24、popBack 6/21、popFront 1/21、concat 72/72（並びを変えると 16/72）。

### 前回（`strictFieldAccess` の差があった回）との違い

- `popBack`（(a)）：10/10 → 0/10。前回の式の `gOf(@thisRef, @nodeHeap, nil())` は評価エラーになり使えない。(b) では2026-11-24 と同じ、`g[3]` で `null` を作る式に戻った。予想どおり。
- `setAt`（(a)、W）：0/10 → 2/10。成功した2回の合成時間は 1.73 s と 1.82 s で、制限時間（2 s）ぎりぎりの結果である（このときの負荷は 4.7 と 2.9）。WR は前回と同じ 2/10。
- ほかのメソッド・予算の成否は前回と同じ。

## 事前登録の判定

| 条件 | 手書きの式の推定必要レベル | 結果 |
| --- | ---: | --- |
| `removeAfter`、(a)・(b) | 16 | W・WR とも 0/10 |
| `insert`、(b) | 24 | W・WR とも 0/10 |
| 再帰を許した `append`、(a)・(b) | 18（`gOf` の形） | WR 0/10 |

3つの条件すべてで 0/10 なので、事前登録の「結果の扱い」の **1** に当たる。論文の表8と第6.5節の数値を本記録の結果に置き換え、第6.5節の部品の説明に、フィールド読取り部品の範囲外の扱いも MOLD と同じにしたことを書く。RQ3 の主張は前回の書き換え（限定を外したもの）のまま維持する。

予想との比較：`insert`・`removeAfter`・`swapAfter`・再帰を許した `append` は予想どおり 0/10、`popBack` は予想どおり (a) で 0/10・(b) で成功した。`setAt`（(a)、W）の 2/10 は予想していなかったが、制限時間ぎりぎりの結果である。

## 注意

- 負荷が高い時間帯があった（103試行で 10 超）。タイムアウトに近い結果（`setAt` の (a)）は負荷に左右されうる。0/10 の条件の失敗はすべて制限時間いっぱいまで探索した結果である。
- PBE問題の数と状態表現のための部品は手法で異なる。MOLD は実演を追加の仕様として用いる。成否は入出力例への適合で判定した。
