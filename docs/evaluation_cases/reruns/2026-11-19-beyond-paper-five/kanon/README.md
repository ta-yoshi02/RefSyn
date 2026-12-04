# insertBeforeLast・dllPopBack を Kanon で記録した確認（2026-11-19〜20、未コミット）

主結果（`../requests/`、値の正負が混在）と開発用の確認（`../dev/requests-positive/`、値がすべて正）の実演を、それぞれ Kanon の画面で記録した。構造・値・引数・編集は生成した実演と同じにした。

各記録で、次を確かめた。

- 合成
- 反映後の実行の構造
- 再送
- 生成した要求との比較
- 評価用入力（`../refs/<課題>.mjs`、主結果と同じ）での評価

## 起動前の状態（`state-before-launch.json`）

- サーバー `target/debug/refsyn`：sha256 `4a2669e1…`。これまでの Kanon 確認と同じ実行ファイルで、終了後も同じだった。
- `run_payload`：sha256 `3bb7586d…`。
- escher-ts `dist` の全120ファイルが保存した一覧と一致した。
- アダプター `53be39fe…`。
- Kanon `93e6ba7`（変更なし）。

## Kanon でのプログラム（`programs.mjs` → `<課題>-<版>.js`）

- 生成した要求から、同じクラス・構造・値・引数のプログラムを機械的に作った。
- 構造は、配列を使わない補助関数で作った。`c(v, next)` は単方向、`d(v, next)` は双方向で `prev` も張る。
- 各プログラムの3回の呼出しが3件の実演になる。

## 結果（`results.json`）

`run.mjs` は、Kanon の要求と生成した要求を、同じ `run_payload` で再送して比べた。

| 記録 | 画面上の編集の種類と順序 | Kanon が送った要求 | Kanon の要求の結果 | 生成した要求の結果（同じ実行ファイル） |
| --- | --- | --- | --- | --- |
| insertBeforeLast・主結果 | 3件とも生成した実演と同じ | **壊れている**（下記） | **HTTP 400**（`demonstration 2: object __temp1 appears twice`） | passed、3/27（過適合、以前の結果と同じ式） |
| insertBeforeLast・正の値 | 同上 | **壊れている**（同じ形） | **HTTP 400**（同上） | passed、**27/27**（再帰の式） |
| dllPopBack・主結果 | 3件とも同じ（`deleteEdge next`・`deleteEdge prev`） | 生成した要求と端点まで同じ | passed 3/3、2/18。コードは生成した要求と同じ | passed、2/18 |
| dllPopBack・正の値 | 同上 | 同上 | passed 3/3、**18/18**。コードは生成した要求と同じ | passed、18/18 |

- 生成した要求の穴の式は、4つとも以前の実行（`../results.json`、`../dev/positive/results.json`）と同じだった。
- **dllPopBack：**
  - 主結果版は、Kanon で記録しても値の符号で実演を見分ける過適合の式になった（`this.val >= 0 ? this : …`）。
  - 正の値版は、`nthNext(this, 2) === null ? this : rec(this.next)` になった。
  - 反映後に Kanon で実行した最終行の構造は、両版とも3つの実演で末尾のノードが外れていた。
    - 主結果版：`r1` は 5 だけ、`r2` は −40→33→8、`r3` は6ノード。
    - 正の値版：`r1` は 105 だけ、`r2` は 540→633→708、`r3` は6ノード。
  - 過適合の式も、実演そのものでは正しく動く。
- **insertBeforeLast：** Kanon の画面からは合成できなかった。合成の能力の問題ではなく、Kanon が要求を作る段階の問題である（下記）。

## insertBeforeLast で Kanon が送った要求の誤り

画面上の操作列（`focusedTestOperations`）は、生成した実演と同じだった。1件目では次の順になる。

1. `addNode Node`
2. `addNode 800 literal`
3. `addEdge __temp1 → __temp2 val`
4. `addEdge __temp1 → main-call2 next`
5. `editEdgeReference main-call1: main-call2 → __temp1 next`

送られた要求では、既存の末尾ノード `main-call2` の ID が、新しいノードの ID `__temp1` に書き換わっていた。

- 4 は `addEdge __temp1 → __temp1 next`（自己ループ）になった。
- 5 の `oldTo` は `__temp1` になった。
- 2件目・3件目の検証用の状態では、前の実演のオブジェクトが同じ ID で2回現れた（`__temp1`、`__temp3`）。

RefSyn は、この要求を ID の重複として拒否した（HTTP 400）。主結果版と正の値版の両方で、同じ形で起きた。

原因は、Kanon `src/js/testize.js` を読んだ範囲では次のとおりである。関数を単独で動かして確かめてはいない。

- 要求を作るとき、`buildTempToActualIdMapping` が実行時のヒープと期待する図を、変数から同じ経路でたどって対応付ける。
- 対応付けの候補が二つあるときは、`__temp` の ID を多く含むほうを採る。
- insertBeforeLast では、`r1.next` の位置にあるものが二つの図で違う。メソッドが空のときの実行時は元の末尾 `main-call2` で、期待する図では新しいノード `__temp1` である。
- そのため、新しいノードと元の末尾が同じオブジェクトと見なされる。`normalizeOperationsWithRuntimeMap` が `main-call2` を `__temp1` に置き換える。

変数からの経路の途中に新しいノードを挿入する編集で、起きうると考えられる。

- これまでに Kanon で記録した dllPushBack・append では、新しいノードは末尾（実行時は null の位置）に付くので、この対応付けは起きない。
- 双方向リストの insertAfter（11月5日の記録）も経路の途中に挿入するが、要求は正しかった。なぜ起きなかったかは調べていない。
- どの編集で起きるかの条件は確かめていない。

Kanon は変更していない（サブモジュールは編集しない方針）。

## 操作の範囲と経緯

- 画面の操作で行ったこと：
  - 「set test」、Edit、Add Node、Add Edge
  - ラベルの入力、Literal のチェック
  - 辺の選択と Delete selected
  - accept、Synthesize、最終行のクリック
- スクリプトで行ったこと（UI の意味は変えない）：
  - エディタへのプログラムの設定
  - 対象ノードと `def var` の表示位置の移動
  - 選択された辺と操作列の読取り
  - 送信内容・応答の保存
- Kanon `93e6ba7` の Add Node は、前回の Literal のチェックを引き継ぐ（既知の不具合）。毎回チェックの状態を読み取り、クリックで正しい状態にしてから保存した。
- dllPopBack（主結果版）の2件目で、実演の窓が編集モードのまま開いていた。そのため、Edit のつもりのクリックが Add Node を押していた。ノードを置く前に Back で取り消した。操作列が空のままであることを確かめてから記録した。
- insertBeforeLast の失敗した要求への応答は、送信内容の保存（`dispatchSynthesisRequest` の結果）に残らなかった。そのため、ブラウザーが受け取った応答本文を `*-response.json` に `http_status` と一緒に保存した。サーバーのログでも、受け取った要求は各1件で、同じ理由で拒否していた。

## 限界

- 各記録1回である。dllPopBack の評価用入力は主結果と同じもので、新しく作った入力ではない（18件）。
- 正の値版の実演は、主結果を見たあとで作った開発用の実演である。
- insertBeforeLast の原因は、送られた要求とコードを読んで推定したもので、Kanon の対応付け関数を単独で実行して確かめてはいない。

## その後（2026-11-20）

原因の調査は `../../2026-11-20-kanon-id-mapping/README.md` に、Kanon の修正（未コミット）と回帰テストは `../../2026-11-20-kanon-id-mapping/fix/README.md` にある。

- 原因：変数からの経路の位置による対応付けと、`-call` を含む ID だけを残す処理の組合せ。
- 修正後、補助関数版・正の値の insertBeforeLast を Kanon で記録した。要求は生成したものと同じ端点になり、全体検証を通った。生成と同じコードで、評価用入力で 27/27 だった。
