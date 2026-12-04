# 全状態変換PBEが得た式の、実演外の評価入力での検査（2026-11-29、未コミット）

全状態変換PBE（`../2026-11-29-whole-state-field-readers/`、および前回の `../2026-11-24-whole-state-baseline-current/`・`../2026-11-24-paper-four-more/whole-state/`）が入出力例を満たして得た式を、MOLD の RQ2 と同じ評価入力で実行し、参照実装の結果と比べた。合成はしていない。

## 方法（`heldout_eval.mjs`）

- **式**：記録の文字列から手で書き写した。`showTerm` の結果が記録の文字列と一致することを確かめてから実行する（一致しなければ止まる）。対象は、式が得られた5メソッド（`setAt`、`prepend`、`popBack`、`popFront`、`concat`）。`popBack` は、部品をそろえた本測定の式（`gOf(…, nil())` で `null` を作る）と前回の式（`head(tail(tail(tail(g))))`）の両方。ほかの4つは本測定と前回で同じ式。
- **評価入力**：論文の5メソッドは `../2026-11-18-recursion-check/paper-five/counterexamples/heldout.mjs`、追加の4メソッドは `../2026-11-24-paper-four-more/refs/<method>.mjs`。論文第6.1節の評価入力（`setAt` 132、`prepend` 24、`popBack` 21、`popFront` 21、`concat` 72 件）。
- **符号化**：課題（`../2026-11-29-whole-state-field-readers/tasks_rec.json`）と同じ。ヒープのオブジェクトの順は、受け手からたどれるもの、引数からたどれるもの、その他の根からたどれるもの、の順（Kanon の validation case の `objects` の順に合わせた）。
- **期待値**：参照実装を同じ入力で実行した事後状態（全オブジェクトの `val` と `next`。新しいオブジェクトは末尾に追加）と返り値を、同じ符号化にしたもの。照合は escher-ts の `equalTermValue`（課題の入出力例の照合と同じ）。評価エラーは不一致とする。
- **手順の確認**：同じ手順で、手書きの一般的な式（`check_witnesses.mjs` と同じもの）を実行する。すべての入力で一致すべきもの（9メソッド）と、閉じたヒープを仮定する `append` の式（一部の入力で誤るべきもの）を含む。

## 結果（`results.json`）

| メソッド | 全状態変換PBEの式 | 評価入力での一致 |
| --- | --- | --- |
| setAt | `pairHeap(storeAtRef(fHeap, nthNextRef(this, …, arg0), arg1), gHeap)` | **132/132** |
| prepend | `pairHeap(insert(fHeap, arg0, arg0), insert(gHeap, arg0, this))`、返り値 `freshRefFromHeap(nodeHeap)` | 19/24 |
| popBack（本測定） | `if isNull(g[2]) then g[g[0]] := g[2] else g[g[1]] := gOf(this, nodeHeap, nil())` | 6/21 |
| popBack（前回） | 同上で、else 側の `null` を `g[3]` で作る | 6/21 |
| popFront | `pairHeap(fHeap, tail(tail(tail(concat(gHeap, tail(gHeap))))))`、返り値 `head(gHeap)` | 1/21 |
| concat | `pairHeap(fHeap, tail(storeAtRef(cons(this, gHeap), arg0, arg0)))` | **72/72** |

手書きの一般的な式は、9メソッドすべてで全入力に一致した（`setAt` 132/132、`prepend` 24/24、`insert` 132/132、再帰の `append` 24/24、再帰の `popBack` 21/21、`popFront` 21/21、`removeAfter` 87/87、再帰の `concat` 72/72、`swapAfter` 87/87）。閉じたヒープを仮定する `append` の式は 8/24 で、ほかのオブジェクトがある入力で誤った。手順は、一般的な式とそうでない式を区別できている。

### 式ごとの読み

- **setAt**：手書きの式と同じ一般的な式。
- **prepend**：追加する値 `arg0` を、列に挿入する位置としても使っている。`arg0` がヒープのオブジェクト数以上なら末尾への挿入になって正しく、`arg0 = 0` の入力（24件中5件）で誤る。
- **popBack**：列の3番目の要素が `null` かどうかで、書き換える要素を列の1番目か2番目に決め打ちしている。長さ2の入力ではすべて誤る。
- **popFront**：ヒープのオブジェクトがちょうど4個の場合だけ正しい。
- **concat**：`cons(this, g)` で列を1つずらし、位置 `arg0`（引数のリストの先頭の番号）に `arg0` を書いてから先頭を落とすので、結果は `g[arg0 - 1] := arg0` になる。引数のリストがヒープ上で受け手のリストの直後に並んでいれば、`arg0 - 1` は受け手のリストの末尾なので正しい。この符号化の順（受け手からたどれるもの、次に引数）では常にそうなるので、全入力で一致した。

### ヒープの並びへの依存（対照、`results-roots-first.json`）

ヒープの順を「受け手、その他の根、引数」に変えて同じ検査をした（`ORDER=roots-first`）。`concat` の式は 16/72 に下がった。ほかの式の結果と、手書きの一般的な式の結果は変わらなかった。`concat` の式は、リストの構造ではなく、符号化でのオブジェクトの並びに依存している。

## 注意

- ヒープの順は Kanon の validation case の順に合わせたが、Kanon が実際に並べる順を評価入力ごとに再現したものではない。
- `concat` の式は符号化の並びの上では全入力で正しいが、ヒープの番号を使う式なので、オブジェクトのフィールドを読み書きするメソッドへそのまま翻訳することはできない。
- 論文の表6の `popBack` は別に生成した104件で評価しているが、ここでは第6.1節の21件を使った。
