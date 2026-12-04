# Kanon の insertBeforeLast で既存ノードの ID が新しいノードの ID に置き換わる原因（2026-11-20、調査のみ・未コミット）

対象は Kanon `93e6ba7`（`Kanon/src/js/testize.js`）である。この文書の調査の時点では、Kanon・RefSyn の製品コードは変更していない。その後の修正と回帰テストは `fix/README.md` にある（未コミット）。

## 結論

**誤った対応を作る処理**

- `traverseForIdMapping`（`testize.js:1658-1692`）は、変数からの経路の位置だけで、期待する図のノードと実行時の図のノードを対にする。
- 期待する図のノードが `__temp` であれば、照合が成り立つかを調べる前に `idMapping[__temp] = 実行時の ID` を書き込む（`:1662-1664`。照合の判定は `:1680`）。
- `buildTempToActualIdMapping` は照合が失敗しても、途中までの対応表を返す（`:1609`）。

**誤った対応が使われる経路**

- 要求を作る `synthesize` は、前提の図と期待する図の二つの候補のうち、`__temp` を多く含むほうを採る（`:1205-1227`）。
- メソッドが空の時点で、実行時の図（呼出し直後に保存した図、`ast-transforms.js:243`）は前提の図と同じ形である。
- そのため期待する図との照合で、新しいノード `__temp1` と、同じ位置にある既存の末尾 `main-call2` が対になる。
- この候補（`{__temp1: main-call2}`）が採られる。

**条件と結果**

- 次の二つがそろうと、この誤った対は除かれない。
  - `sanitizeIdMapping` は、実行時の ID が `-call` を含むかどうかだけで残すかを決める（`:916`、`isRuntimeScopedId` `:863-865`）。
  - 補助関数の中で作ったオブジェクトの ID は `main-callK-…` で、`-call` を含む。
- 誤った対は `mergeRuntimeIdMapping`（`:892`）で `runtimeToTempMap[main-call2] = __temp1` になる。
- `normalizeIdWithRuntimeMap`（`:881`）は、この対応表を操作列（`:1237`）と検証用の状態（`:1292-1297`）のすべての ID に適用する。
- その結果、次のことが起きる。
  - 自己ループ `addEdge __temp1 → __temp1`
  - 2件目の状態での ID の重複（書き換えられた `main-call2` と、1件目の上書きで作られた本物の `__temp1`）

**同一性の根拠**

対応付けは、変数からの到達経路（フィールド名の列）を根拠にしている。元のオブジェクト ID も編集履歴も使っていない。

- 既存の ID は、`-call` を含めば比較の対象にもならない（`:1665-1667` で実行時の ID に上書きされる）。
- 編集履歴（`addNode` で作ったのはどれか）は参照されない。

**insertAfter（11月5日）で起きなかった理由**

- 同じ誤った候補 `{__temp1: main-new2}` は作られていた（E2）。
- 既存ノードがトップレベルの `new` で作られていて ID が `main-new2` だった。`-call` を含まないので、`sanitizeIdMapping` が捨てた。
- 単方向か双方向か、辺の順序、`prev` による別の経路は関係しなかった（E3・E4）。

## 各段階での ID（insertBeforeLast、補助関数版、1件目 `call3`）

ブラウザで記録した `browser/V1-helper-call3-*.json` と、送った要求 `browser/V1-helper-request.json` から取った。

| 段階 | 受け手（値 5） | 元の末尾（値 −13） | 追加したノード（値 800） | 参照関係 |
| --- | --- | --- | --- | --- |
| 1 編集前の実行時ヒープ（画面の図・`storedActualGraph`） | `main-call1…`（既存） | `main-call2…`（既存） | なし | r1→main-call1→main-call2 |
| 2 画面編集直後（`focusedTestOperations`・画面の図） | `main-call1…` | `main-call2…` | `__temp1`（新規） | main-call1→__temp1→main-call2。操作 `addEdge __temp1→main-call2`、`editEdgeReference main-call1: main-call2→__temp1` |
| 3 accept 後の保存（`storedTest.operations`・`testData`・`precond`）と再実行（`storedActualGraph`） | `main-call1…` | `main-call2…` | `__temp1` | 保存した操作・期待する図は2と同じで、**ここまで ID は正しい**。再実行後の実行時の図は1と同じ（メソッドが空のため） |
| 3' 要求作成中の対応付け（`synthesize` 内） | 対応なし | **`__temp1` と対になる** | `main-call2` と対になる | `buildTempToActualIdMapping(実行時の図, 期待する図)` が `{__temp1: main-call2}` を返し、照合は失敗（`matched=false`）。`runtimeToTempMap = {main-call2: __temp1}` |
| 4 RefSyn へ送る直前の要求 | `main-call1…` | **`__temp1`**（操作・検証用の状態で） | `__temp1` | 操作 `addEdge __temp1→__temp1`（自己ループ）、`editEdgeReference main-call1: __temp1→__temp1`。検証用の状態 `main-call1.next = __temp1`（値 −13） |
| 5 実際に送られた JSON | 4と同じ | 4と同じ。`vis_graph`（正規化しない）では `main-call2` のまま | `__temp1` | 2件目の状態では `__temp1` が2回現れる（値 −13 の書き換えられた元の末尾と、値 800 の本物の新しいノード） |

**ID が最初に変わる関数**

- 誤った値を最初に作るのは `traverseForIdMapping`（`buildTempToActualIdMapping` の中）である。
  - 入力：実行時の図（r1→main-call1→main-call2）と、期待する図（r1→main-call1→__temp1→main-call2）
  - 出力：`{__temp1: "main-call2-FunctionDeclaration1-new1"}`（`matched=false`）
- データ上の ID を実際に書き換えるのは `normalizeOperationsWithRuntimeMap`（`normalizeIdWithRuntimeMap`）である。
  - 入力：保存した操作列と `{main-call2: __temp1}`
  - 出力：自己ループを含む操作列
- 入出力の全体は `browser/V1-helper-mapping-log.json`（ページ内で一時的に包んで記録したもの）にある。

## 単独実行による再現（`repro-mapping.mjs` → `repro-mapping-results.json`）

- Kanon の `testize.js` を変更せずに Node の vm に読み込んだ。
- `synthesize` の1件分の手順（`:1199-1241`）を同じ順序で Kanon の関数を呼んで実行した。

| 実験 | 入力 | 期待する図との照合の候補 | `sanitizeIdMapping` 後 | 出力の操作列 |
| --- | --- | --- | --- | --- |
| E1 | 保存した insertBeforeLast の要求（1件目）と、編集直後の操作列 | `{__temp1: main-call2}`、matched=false | 残る | 自己ループ。**Kanon が送った操作列・`idMapping` と完全に一致** |
| E2 | 11月5日の insertAfter の要求（1件目、ID は `main-newK`） | `{__temp1: main-new2}`、matched=false | **捨てられる** | 正しい |
| E3 | E2 の ID だけを `main-callK-FunctionDeclaration1-new1` に変更 | `{__temp1: main-call2}` | 残る | 壊れる（`addEdge __temp1→__temp1 next`、`editEdgeReference __temp1: …`） |
| E4 | E1 の ID だけを `main-newK` に変更 | `{__temp1: main-new2}` | 捨てられる | 正しい |
| E5a | 最小の図 r→A→B（`-call` の ID）、A と B の間に N を挿入、メソッドは空 | `{__temp1: B}` | 残る | 壊れる |
| E5b | 同じ図で、B の後ろに N を追加（append 型） | 対応なし（B のフィールド数が違うので照合が B で止まり、`__temp` に到達しない） | — | 正しい |
| E5c | E5a の編集で、正しいコードを反映した後の実行時の図（N を実行時の ID で作る） | `{__temp1: N の実行時 ID}`、matched=true（本来の用途） | 残る | **壊れる**。別名の対応表 `buildRuntimeAliasMapping(実行時の図, 前提の図)` が、同じ経路で `main-call2 → N の実行時 ID` を作るため |

## ブラウザでの端から端までの確認（`browser/`）

どちらも同じ2件の実演（値 5,−13 に 800、−40,33,8,60 に 801）である。違いは、既存ノードを補助関数で作るか、トップレベルの `new Node()` で作るかだけにした。

| 記録 | 既存ノードの ID | 期待する図との照合の候補 | 要求 | RefSyn（`run_payload`、同じ実行ファイル） |
| --- | --- | --- | --- | --- |
| V1（`c(v, next)` で作る） | `main-call2-FunctionDeclaration1-new1` など | `{__temp1: main-call2}` | 自己ループ、2件目で `__temp1` が重複 | **HTTP 400** `demonstration 2: object __temp1 appears twice` |
| V1 の1件目だけ | 同上 | 同上 | 自己ループ | **HTTP 400** `demonstration 1: created object __temp1 reuses an existing ID` |
| V2（トップレベルの `new`） | `main-new2` など | `{__temp1: main-new2}`（同じ誤り） | 正しい（`sanitizeIdMapping` が捨てた） | **HTTP 200**、全体検証を通過 |

## RefSyn が拒否するまでの経路

1. `handle_synthesis`（`src/lib.rs:195`）が `synthesize_core`（`:242`）を呼ぶ。
2. `pipeline::plan`（`src/pipeline.rs:22`）が `demonstration::read` を呼ぶ。
3. `read`（`src/demonstration.rs:109`）は、すべての実演の検証用の状態を先に読む（`read_demonstration`、`:144`）。
   - 2件目の状態で同じ ID が2回あるので、`:193-196` で「object __temp1 appears twice」になる。
   - 1件だけの要求では状態の読取りは通る。その後、操作グラフを作るときに `addNode __temp1` が既存の ID（書き換えられた元の末尾）と重なり、`src/operation_graph.rs:96-98` で拒否される。
4. エラーは `synthesize_core` で HTTP 400 の応答になる（`src/lib.rs:255-263`）。理由は `list_environment_info` に入る。

## 発生に必要な条件

実行で確かめたこと：

- 期待する図で、新しいノードが、変数からの経路上で既存ノードがあった位置に入る（途中への挿入）。
  - 末尾への追加（E5b）では起きない。
- 既存ノードの ID が `-call` を含む（補助関数などの呼出しの中で作られた）。
  - トップレベルの `new` で作ったもの（`main-newK`）では起きない（E2、E4、V2）。
- 要求を作る時点で、その呼出しの実行時の図がまだ編集前の形である（メソッドが空のとき）。

まだ確認していないこと：

- 正しいコードを反映した後に再び合成するとき（E5c）。
  - 別名の対応表が同じ形で壊れることは単独実行で示した。
  - ブラウザでは確かめていない。
- 対象が木構造のとき、根の付け替えなどのとき。
- 複数の変数が同じノードを指すとき。
- 変数自体の付け替え（`addVariable`）を含む実演のとき。

## 修正案（実施していない）

対応表の本来の目的は、正しいコードを反映して再び合成するときに、メソッドが実際に作ったオブジェクトの実行時の ID を、実演の `__temp` の ID に結び付けることである。この目的を保ったまま、既存ノードの同一性を守る。

**1. 新規ノードの対応先を、呼出しの前に存在しなかったオブジェクトに限る（最小）**

- `synthesize` で、`sanitizeIdMapping` の後、`mergeRuntimeIdMapping` の前に入れる（`:1228-1231` の間）。
- 前提の図（`precondGraphPayload`）にある ID を値に持つ対を捨てる。
- 呼出し前から存在したオブジェクトは、定義上、この呼出しで作られた `__temp` ノードの実体ではありえない。
- 本来の用途（E5c の `{__temp1: N の実行時 ID}`）は、N が前提の図にないので残る。
- 影響範囲：`synthesize` の要求作成だけ。要求に入れる `idMapping` も同じに絞られる。
  - RefSyn は `idMapping` を読み込むが（`src/lib.rs:55-56`）、`src/` と `tests/` で `.id_mapping` を使う箇所はない。
  - したがって RefSyn 側の影響は、正規化された操作列と状態だけである。

**2. 別名の対応表にも同じ考え方を入れる（E5c のため）**

- `traverseForRuntimeAlias`（`:1704-1706`）が `aliasMapping[前提の ID] = 実行時の ID` を書くのは、次の二つを満たす場合に限る。
  - 前提の ID が実行時の図に存在しない（再実行で ID が変わった場合）。
  - 照合が成功した。
- 同じ ID のオブジェクトが実行時にもあるなら、それは同じオブジェクトであり、別名ではない。

**3. 必要なら、`buildTempToActualIdMapping` が照合失敗時に途中までの対応表を返す動作（`:1609`）を見直す**

- 1と2で既存ノードの取違えは防げる。
- 3は、間違ったコードが反映されているときに、新規ノード同士を取り違えないための追加の対策で、今回の失敗には必須ではない。

採らない回避策：

- RefSyn の重複検査を緩めること
- 送信直前に ID を振り直すこと
- 途中への挿入を禁止すること

これらは原因を隠すだけである。

## 修正時に必要な回帰テスト

**Kanon（jest。`testize.js` を `repro-mapping.mjs` と同じ方法で読み込める）**

- E1・E3・E5a：途中への挿入で、`-call` の既存 ID が新規 ID に書き換わらないこと。
  - 操作列に自己ループがないこと。
  - `runtimeToTempMap` に既存 ID がないこと。
- E5c：正しいコードを反映した後で、次の二つが成り立つこと。
  - 新規ノードの実行時 ID は `__temp1` に対応付けられる（本来の目的）。
  - 既存の `main-call2` は書き換わらない。
- E2・E4・E5b：これまで正しかった場合が変わらないこと。
- 2件以上の実演で、`runtimeToTempMap` を共有しても検証用の状態に ID の重複が生じないこと。

**ブラウザでの確認**

- 補助関数版の insertBeforeLast（`browser/V1-*` と同じ手順）で、RefSyn が要求を受け付けること。
- 以前の記録（insertAfter、dllPushBack、append、popBack）で、送る要求が変わらないこと。

## ファイル

| ファイル | 内容 |
| --- | --- |
| `repro-mapping.mjs` | 単独実行の再現（E1〜E5c）。`node docs/evaluation_cases/reruns/2026-11-20-kanon-id-mapping/repro-mapping.mjs` |
| `repro-mapping-results.json` | その出力 |
| `raw-operations-insertBeforeLast-demo1.json` | 1件目の編集直後の操作列（ブラウザで accept 後に保存された `storedTest.operations`。前回の画面ログの書き起こしと同じだった） |
| `browser/V1-helper-*` | 補助関数版。各呼出しの段階1〜3の状態、対応付けの入出力、要求、RefSyn の出力（`*-run_payload.out`） |
| `browser/V1-helper-request-demo1-only.json` | V1 の要求から1件目だけを取り出したもの（RefSyn の別の検査を確かめるため） |
| `browser/V2-toplevel-*` | トップレベルの `new` 版。同じ内容 |

## 一時的に追加したもの（製品コードではない）

- ブラウザのページ内で次の6関数を包み、入力と出力を記録した。Kanon のファイルは変えていない。
  - `buildRuntimeAliasMapping`
  - `buildTempToActualIdMapping`
  - `sanitizeIdMapping`
  - `mergeRuntimeIdMapping`
  - `mergeRuntimeAliasMapping`
  - `normalizeOperationsWithRuntimeMap`
- 最初の包み方は、戻り値が `undefined` のときに例外を出した。V1 の最初の Synthesize は要求を作らずに止まった。
  - Kanon のソースから元の関数を取り直して包み直し、もう一度 Synthesize を押した。
  - 記録した要求は、2回目のものである。
- 要求は RefSyn に送らず保存した（`dispatchSynthesisRequest` を置き換えた）。RefSyn での確認は `run_payload` で行った。
- `.claude/launch.json` に一時的なキャプチャ用の設定を加え、終了後に外した。
