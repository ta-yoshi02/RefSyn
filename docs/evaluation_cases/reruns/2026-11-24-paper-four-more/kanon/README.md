# popFront・removeAfter・swapAfter・concat を Kanon で記録した確認（2026-11-24、未コミット）

主結果 A（`../README.md`、`../PREREGISTRATION.md`）では、この4メソッドに生成した実演を使い、Kanon での記録は行わなかった（実行時にポート3030が別のセッションに使われていたため）。ここでは、同じリスト・同じ値・同じ添字の3回の呼出しを Kanon の画面で与えた。そのうえで、合成・反映・実行後の構造、および主結果 A と同じ評価用入力での結果を確かめた。手順は `../../2026-11-19-restructuring-eval/kanon/` と `../../2026-11-19-kanon-boundary/` に従った。

## 起動前の状態（`state-before-launch.json`）と終了後（`state-after.json`）

- サーバー `target/debug/refsyn`：sha256 `010a120c…`（2026-11-20 17:02 にビルド）。`localhost:3030` で起動した。
- `run_payload`：sha256 `6c44dd5a…`。主結果 A と同じ。
- アダプター（`53be39fe…`）、`escher_bridge.rs`（`603eff61…`）、`run_escher.js`、比較器、`whole-method-validation.mjs`：いずれも主結果 A の `pinned` と一致した。
- escher-ts `dist` の全120ファイル：主結果 A と一致した。一覧は `escher-ts-dist.sha256`。
- Kanon：`93e6ba7` に、未コミットの ID 対応付けの修正（`../../2026-11-20-kanon-id-mapping/fix/kanon-testize.diff`、v2）を当てた作業ツリー。`git -C Kanon diff` はこの差分と同一で、`index.html` は `src/js/testize.js` を直接読む。したがって **修正は適用された状態で使った**。今回のメソッドはどれもオブジェクトを作らないので、この修正が対象とする新規ノード（`__temp`）の対応付けは起きない。HTTP 400 は起きなかった。
- 終了後、上のハッシュと Kanon の差分はすべて変わっていなかった（`state-after.json`）。起動したプロセス（サーバー、`python3 -m http.server 8001`、保存用サーバー `127.0.0.1:8765`、内蔵ブラウザ）はすべて止めた。

## Kanon でのプログラム

- クラスは生成したリクエストの `validation.classes` と同じにした（`constructor() { this.next = null; }`、メソッドの本体は空）。
- リストは、配列を使わない補助関数 `cons(v, next)` で作った。

| メソッド | 最上位のプログラム | 1件ごとの編集（画面の操作） |
| --- | --- | --- |
| popFront | `a = cons(39, cons(27, cons(53, cons(89, null))))`、`b = a.next`、`c = b.next`。続けて `a.popFront()`、`b.popFront()`、`c.popFront()` | 受け手の `next` を削除（Delete selected）、`def var` から元の2番目へ `return`（Add Edge） |
| removeAfter | 長さ7 `[39, 27, 53, 89, 46, 60, 18]` に `a.removeAfter(1)`、`(3)`、`(0)` | i 番目の `next` を i+2 番目へ付け替え（Edit Edge） |
| swapAfter | 長さ6 `[39, 27, 53, 89, 46, 60]` に `a.swapAfter(0)`、`(2)`、`(1)` | a→c、b→c.next、c→b の順に3回付け替え |
| concat | `a = cons(39, null)`、`x`＝[27, 53, 89]、`y`＝[46, 60]、`z`＝[18]。続けて `a.concat(x)`、`(y)`、`(z)` | 受け手のリストの末尾から引数へ `next` を追加（Add Edge） |

popFront について：

- 生成した実演では、2回目・3回目の受け手は前の呼出しの返り値である。
- Kanon では合成前のメソッドが `undefined` を返すので、返り値を受け手にすると2回目が例外になる。
- そこで、元の2番目・3番目のノードを変数 `b`・`c` で持っておいた。
- 受け手のオブジェクトは生成した実演と同じである。

**生成した実演との比較**（オブジェクトを `val` で名付けて比べた。`results.json`）：

- 4メソッドとも、各呼出しの受け手・引数・編集の種類・順序・対象は、生成した実演と同じだった。
- 実演前の状態も、オブジェクトとフィールドの集合として同じだった。
- 違いは validation の objects の並び順だけである。どこからも届かないオブジェクトの順が違った（popFront の3件目、removeAfter の3件目、concat の1件目）。

## 結果（`results.json`）

| メソッド | Kanon の `lastSynthesis` | 再送の全体検証 | 再送のコード | 主評価（前提内） | 前提外 | 反映後の実行の構造 |
| --- | --- | --- | --- | --- | --- | --- |
| popFront | `applied: true`、passed 3/3 | passed 3/3 | Kanon の応答・生成した実演の結果と同じ | **21/21** | 3/3 | 参照と一致 |
| removeAfter | 同上 | passed 3/3 | 同上 | **87/87** | 21/45 | 参照と一致 |
| swapAfter | 同上 | passed 3/3 | 同上 | **87/87** | 24/45 | 参照と一致 |
| concat | 同上 | passed 3/3 | 同上 | **72/72** | 24/24 | 参照と一致 |

- 再送：保存したリクエスト（`<メソッド>-request.json`）を同じ `run_payload` に渡した（`ESCHER_*`・`REFSYN_*` は外した）。応答は `<メソッド>-resend-response.json`。
  - 補助関数の列と合成したメソッドの本体は、Kanon が受け取った応答とも、主結果 A の応答（`../responses/main/`）とも、文字列として同じだった。
- 主評価と前提外の入力：`../refs/<メソッド>.mjs`・`<メソッド>-excluded.mjs` を、主結果 A と同じ比較器で比べた。
  - 主評価では、不一致・例外・時間切れは0件だった。
  - 前提外の不一致（removeAfter 24件、swapAfter 21件）は、主結果 A の数と同じだった。前提外は主指標の N に含めない。
- 反映後の実行の構造：
  - 反映後、Kanon はプログラムを再実行し、3つの呼出しのテストがすべて `passed: true` になった（`*-end-heap-after-synthesis.json` の `tests_passed`）。
  - そのうえで最終行の後の行で、Kanon が表示した図を読み取った。
  - 同じ最上位のプログラムを参照実装のクラスで実行した結果と、次の3点を比べた。
    - 変数が指すノード
    - 表示された各ノードの `next`
    - 変数から届くノードがすべて表示されていること
  - 4メソッドとも一致した。
  - popFront では、どこからも届かない元の末尾（89）は図に出なかった。参照でも `next` は null である。
- 最終行の構造（値で表記）：
  - popFront：`a`=39、`b`=27、`c`=53。どれも `next` が null
  - removeAfter：`a`: 39→89→46→18。外したノードは 27→89、53→89、60→18 のまま残る
  - swapAfter：`a`: 39→53→46→27→89→60
  - concat：`a`: 39→27→53→89→46→60→18。`x`=27、`y`=46、`z`=18

### 合成前の図について

- `*-end-heap-before-synthesis.json` は、合成前（メソッドが空）の最終行の図である。
- 合成前は各呼出しのテストが失敗する。Kanon は失敗した呼出しの後の状態を実演の状態で上書きするので、この図はすでに期待する形になっている（`tests_passed` はすべて false）。
- このため「反映後の構造が参照と一致した」ことの根拠は、次の2つである。
  - 反映後にすべてのテストが通ったこと（上書きされない）
  - そのときの図の比較
- restructuring-eval では返り値を変数に代入していたので、合成前の図は空だった。今回はその点が違う。

## 操作の範囲

- 画面の操作で行ったこと：
  - 呼出しの括弧へのホバーと「set test」
  - Edit、Add Edge（`def var` から `return`、concat の `next`）、Edit Edge と端点のドラッグ（付け替え）、Delete selected（popFront）
  - ラベルの入力、save、accept、Synthesize、最終行のクリック
- スクリプトで行ったこと（UI の意味は変えない）：
  - エディタへのプログラムの設定
  - ノードの表示位置の移動（`moveNode`、`fit`）。swapAfter の2件目では、重なった2本の辺を分けるために1ノードを動かした
  - 状態の読取り：`focusedTestOperations`、`storedTest`、`selectedCallInfo`、`lastSynthesis`、エディタの内容、ノード・辺・付け替え用の端点の画面位置
  - 送信内容と応答の保存。`dispatchSynthesisRequest` を包み、引数をそのまま元の関数へ渡し、保存用サーバーへ送った
  - 最終行の図の保存
- 付け替え（`editEdgeReference`）の後は Kanon の編集モードが外れるので、毎回 Edit を押し直した。
- 押し直した直後は Add Node モードになっていることがあった。その場合は Back で戻すか、出てきた Add Node のポップアップを cancel した。cancel は操作列に何も残さないことを、毎回 `focusedTestOperations` とノード数で確かめた。
- 実演ごとにページを読み込み直し、Kanon の状態を空にした。

## 見つかったこと

- concat の反映後のソースで、エディタの構文検査が補助関数 `concat_h0` の行に警告「Confusing use of '!'」を出した（`concat-source-after.json` の `editor_annotations`）。実行とテストには影響しなかった。
- 各実演の前に配列ではなく `cons` を使ったので、生成した実演にないオブジェクトはヒープに入らなかった。

## 示さないこと

- 利用者が適切な実演を自分で選び、操作できるか。今回は、手順と与える実演を知ったうえでの記録である。
- WASM・Worker の経路、公開 Pages での動作。今回はネイティブ版サーバーだけを使った。
- 評価用入力以外での正しさ。比較は有限の入力集合で行った。
- ID 対応付けの修正を外した Kanon `93e6ba7` での動作。今回は修正を当てた作業ツリーだけで試した。

## ファイル

- `<メソッド>-request.json`・`<メソッド>-response.json`：画面から送られたリクエストとその応答
- `<メソッド>-resend-response.json`：再送の応答
- `<メソッド>-source-after.json`：反映後のエディタの内容と `lastSynthesis`
- `<メソッド>-end-heap-before-synthesis.json`・`-after-synthesis.json`：最終行の図と各テストの通過状態
- `run.mjs`：再送・評価・比較（リポジトリのルートで `node docs/evaluation_cases/reruns/2026-11-24-paper-four-more/kanon/run.mjs`）
- `results.json`：結果
- `state-before-launch.json`・`state-after.json`・`escher-ts-dist.sha256`：状態の記録
