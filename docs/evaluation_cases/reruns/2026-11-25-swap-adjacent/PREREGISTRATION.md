# swapAdjacent（隣り合う2ノードの値の交換）の再評価：実行前に決めたこと（2026-11-25、実行前に記録）

この文書は、swapAdjacent を現在の RefSyn で一度も合成する前に書いた（旧記録の payload の再実行も含めて、合成はまだ1回もしていない）。合成の前に行ったのは次の確認だけである。

- 要求の生成（`gen.mjs`）が意図した編集列になること（`main` の変種 `new-ba-ab-ba`・`reuse-ab-ba-ab` と、掃引 `default {0,2,4}`（ORDER=alt）を目で確認）。
- 比較器が参照実装どうしで全件一致すること（評価用入力 108/108、除外した入力 24/24。旧 payload 用の `Obj` 版も同じ）。誤った実装（`a.val = a.next.val` だけ）では 103/108 が不一致になること。
- 旧 payload の機械的な変換（`old-payload/convert.mjs`）で、`method_calls`・`vis_graph` が元と同一で、足したのが `validation` だけであること。

実行後に変えた点は、末尾の「変更記録」にだけ書く。

## 背景

`../2026-09-09-null-guard-removal/swap_adjacent_value/` の記録では、旧コミット `3b323c5` で swapAdjacent（クラス `Obj`、値 `f`、次 `g`、長さ5のリストに i = 1、3、2）の4つの穴はすべて解けたが、組み立てたメソッドは3件の実演の9観測すべてで期待と違った。原因は、同じ種類の2つの書込み（`f` への2回の書込み）の対応が一意に決まらないことと診断された。

## 合成器の条件

`../2026-11-24-paper-four-more/PREREGISTRATION.md` と同じ。

- RefSyn：作業ツリー（HEAD `7fcebff` ＋未コミットの変更）。走査部品は `nthNextRef` だけ（`src/escher_bridge.rs` sha256 `603eff61…`）、C1 版アダプター（`53be39fe…`）。escher-ts `4e7c4bc` の dist（作り直さない）。
- `target/debug/examples/run_payload`（sha256 `6c44dd5a…`、2026-11-24 13:20 ビルド、paper-four-more と同じ）の写しをセッションの一時ディレクトリに取り、それを使う。サーバーは使わない（Kanon の記録を除く）。
- 予算は既定値（`maxCost=20`、尺度ごとに 2 s、`searchSizeFactor=3`）。`ESCHER_*`・`REFSYN_*` は外す。
- 毎回の合成の前に固定ファイル（アダプター・`run_escher.js`・`escher_bridge.rs`・比較器・`whole-method-validation.mjs`・escher-ts dist 全体・実行ファイルの写し）のハッシュを開始時と比べ、変わっていたら止める（`run.py`）。
- 1つずつ順に実行する。Node v22.17.0、Apple M2。計算機は測定専用ではない。

## 対象と参照実装（`programs.mjs`）

```js
swapAdjacent(i) { let a = this; for (let k = 0; k < i; k += 1) a = a.next; const b = a.next; const t = a.val; a.val = b.val; b.val = t; }
```

- クラス `Node { val, next }`（コンストラクタで `next` を null）。前提条件：0 ≤ i ≤ 長さ − 2（b ≠ null）。返り値なし、オブジェクトは作らない。
- 評価用入力は paper-four-more と同じ作り方（長さ 1、2、3、4、6、7、9、12 × 配置 head・interior・shared、添字は 0〜長さ−1 のすべて）。前提条件を満たす **108件** を評価用入力、満たさない **24件**（i = 長さ−1）を除外した入力として別に数える。評価用入力の値には重複がある（`[5, -13, 0, 71, 5, -2, 60, 0, …]`）ので、a と b の値が等しい入力も含まれる。
- 比較は `scripts/compare_with_reference.mjs`。主指標：全体検証を通り、評価用入力すべてで参照と一致すること（n/N）。

## 実験 0：旧記録の payload

- `old-payload/payload-original.json`（旧記録の `payload.json` の写し）を、そのまま `run_payload` に渡す。
- 現在の `run_payload` は全体検証に `validation` 節（クラスのソースと各呼出しの事前状態）を要する。旧 payload にはないので、そのままでは採用されない（validation が unavailable になる）と予想する。結果をそのまま報告する。
- `old-payload/payload-converted.json`：`convert.mjs` で `validation` 節だけを足したもの。実演の内容（`method_calls`・`vis_graph`）は一字も変えない。クラスは旧 `validate.mjs` と同じ `Obj`（`f` は undefined、`g` は null で初期化）、メソッド `swapAd(i)` は空。事前状態は各呼出しの `precondGraph` から作る。
- 両方を1回ずつ実行し（`MODE=old`）、穴の式・全体検証・コードを記録する。passed なら、`Obj` 版の同じ評価用入力（`old-payload/refs/`、108件・24件）でも比べる。
- 旧 payload の編集は「既存の値の節点への付け替え」（後述の reuse 形式）で、3件とも a を先に編集している（ab）。リストは長さ5で、i = 3 は b が末尾になる。

## 実験 A：主結果

### 実演

- 長さ6のリスト `[39, 27, 53, 89, 46, 60]`（ID `main-new1`〜`main-new6`）に swapAdjacent(1)、(3)、(2) を続けて呼ぶ。各呼出しの事前状態は前の呼出しの事後状態。
  - 状態の列：`39,27,53,89,46,60` → `39,53,27,89,46,60` → `39,53,27,46,89,60` → `39,53,46,27,89,60`。各呼出しで交換する2つの値は異なる。
- 編集は参照実装の実行前後の差分から生成する（Kanon の画面での記録ではない）。1回の呼出しの編集は `val` への2つの書込み。

### 変種（16通り、すべて事前に決めた）

- **編集の順**（呼出しごと）：`ab` = a.val を先に書く、`ba` = b.val を先に書く。3回の呼出しの全組合せ 8通り。
- **値の与え方**：
  - `new`：新しい数値の節点を足して付け替える（`addNode` + `editEdgeReference`）。Kanon で数値を Add Node して辺を付け替えたときの記録の形（`tests/recordings/setAt` と同じ）。
  - `reuse`：相手のノードの既存の値の節点へ付け替える（`editEdgeReference` だけ）。旧 payload の形。
- 変種名は `<値の与え方>-<呼出し1>-<呼出し2>-<呼出し3>`（例：`new-ab-ba-ab`）。
- **主結果は `new-ab-ab-ab`**（生成器の既定）。呼出しによって順が違う変種（`ab` と `ba` の混在、6×2 = 12通り）が、対応の曖昧さが効きうる場合である。
- 各1回。記録：穴の式、全体検証、評価用入力 n/108、除外した入力 n/24、`run_payload` 全体の時間、採用されたメソッドの本体。

## 実験 B：最小の実演の掃引

paper-four-more と同じ手順。

- 長さ6のリストで添字 0〜4（4 は b が末尾、前提条件の内側）。大きさ1〜3のすべての組合せ（5 + 10 + 10 = 25）。
- 1項目に1件、小さい添字順、それぞれ別の新しいリスト。実演 n のノード i の値は `VALS[(i + 3n) % 12]`、ID は `demo{n+1}-node{i}`。値の与え方は `new`。
- 値の組：`default` `[14, -8, 23, 0, 31, -5, 17, 42, 9, -12, 26, 3]`、`alt` `[101, 213, …, 1237]`。1件の実演の中の6値はどちらの組でも互いに異なる（交換する2値が等しくなる実演はない）。
- 編集の順：
  - **主掃引 `ORDER=ab`**：すべての実演で a を先に書く。
  - **追加掃引 `ORDER=alt`**：実演 n（0から）が偶数なら `ab`、奇数なら `ba`。2件以上の組合せで順が混在する。
- 合計 25 × 2 値の組 × 2 順 = 100回、各1回。
- 報告：値の組・順ごとに、評価用入力すべてで一致した組合せと、そのうち包含で最小のもの。失敗は段階（拒否・探索の失敗・全体検証の失敗・過適合）で数える。

## 実験 K：Kanon での記録

- 開始時にポート 3030・8001 が空いていた（`lsof` で確認）。内蔵ブラウザの道具も使える。したがって行う。
- 手順は `../2026-11-24-paper-four-more/kanon/README.md` と同じ。
  - サーバー `target/debug/refsyn`（sha256 `010a120c…`）を `localhost:3030` で起動する。
  - Kanon は `93e6ba7` ＋未コミットの ID 対応付けの修正（`git -C Kanon diff` が `../2026-11-20-kanon-id-mapping/fix/kanon-testize.diff` と同一であることを起動前に確認）。`python3 -m http.server 8001` で配信する。
  - 送信内容・応答の保存は `dispatchSynthesisRequest` を包んで行う。
- 記録する実演：主結果と同じリスト・添字・値で、`a = cons(39, cons(27, …))`、`a.swapAdjacent(1)`、`(3)`、`(2)`。値の書込みは Add Node で数値の節点を作り、`val` の辺をそこへ付け替える（`new` 形式）。
  - K1：3件とも a を先（`new-ab-ab-ab` に対応）。
  - K2：時間が許せば、2件目だけ b を先（`new-ab-ba-ab` に対応）。
- 確認：Kanon の `lastSynthesis`、保存した要求を同じ `run_payload` に再送した結果（全体検証・コード）、生成した実演の対応する変種とコードが同じか、編集の種類・順・対象が生成した実演と同じか、評価用入力 n/108・除外 n/24、反映後の最終行の構造（参照実装のクラスで同じプログラムを実行した結果との比較）。
- 起動したプロセス（サーバー、http.server、保存用サーバー、ブラウザのタブ）は終了時にすべて止める。

## 実験 S：swapAfter の再送

- `../2026-11-24-paper-four-more/kanon/swapAfter-request.json`（Kanon で記録した要求）を、同じ `run_payload` の写しに1回だけ渡す。
- 確認：全体検証、コード（補助関数の列と本体）が同ディレクトリの `swapAfter-response.json`・`swapAfter-resend-response.json` と文字列として同じか、`../2026-11-24-paper-four-more/refs/swapAfter.mjs`（87件）・`-excluded.mjs`（45件）での結果。前回は 87/87、除外 24/45。掃引はやり直さない。

## 予想（実行前、解釈のため）

- 実験 0：元のままは validation unavailable で採用されない。変換したものは、現在の対応付け規則（各フィールドの最後の書込みを残す対応を優先し、矛盾する PBE 問題を拒否する）と全体検証により、正しいメソッドが採用されるか、少なくとも誤ったものは採用されない。
- A：`ab` だけ・`ba` だけの変種は正しくなる。混在する変種は、対応が誤れば PBE が矛盾して拒否されるか、全体検証で落ちるはずで、**誤ったメソッドが採用されることはない**と予想する。正しくなるかどうかは予想しない。
- B：添字2以上の1件で十分（insert・setAt と同様）と予想するが、swapAfter では添字0が要ったので外れうる。

## 変更記録

- 2026-11-25 14:58（実験 0・A）、14:58〜14:59（B、100回）、15:00〜15:06（K、K1・K2 とも記録）、14:59（S）に、上の条件のまま各1回だけ実行した。条件・入力・参照実装・スクリプトは変えていない。固定したファイルのハッシュは全実行で不変で、2026-11-24 paper-four-more の `pinned` と一致した。
- 実行後に `analyze.py`（B の集計だけ）、`kanon/run.mjs`（K の再送・比較）、`swapAfter-resend/run.mjs`（S）を足した。いずれも上に書いた確認をそのまま行うもの。
- 起動前の記録で、RefSyn の追跡ファイルの差分全体のハッシュ（`git diff`）は 2026-11-24 の記録（`53ba09bf…`）と違った（今回 `306e1001…`）。固定したファイル（アダプター・`escher_bridge.rs`・ランナー・比較器・検証器・escher-ts dist・2つの実行ファイル）はすべて同じだった。
