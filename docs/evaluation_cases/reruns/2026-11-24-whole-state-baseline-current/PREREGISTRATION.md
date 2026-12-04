# 全状態変換PBEの再実行（現在の部品集合）：実行前に決めたこと（2026-11-24 18:00 JST 記録）

この文書は、全状態変換PBEとMOLDのどちらについても、この実験の合成を一度も実行する前に書いた。
実行前に行ったのは、課題の生成（`make_tasks.mjs`）、アダプターの写しの作成（`prepare_adapter.mjs`）、
手書きの式の検査（`check_witnesses.mjs` → `witnesses.json`、合成はしない）だけである。
実行後に変えた点は末尾の「変更記録」にだけ書く。結果を見てから行った実行は「開発用」として `dev/` に置く。

## 目的

論文（paint2026-yoshio `ja/sections/evaluation.tex`「全状態変換PBE」）の比較を、現在の部品集合で取り直す。
論文の測定（RefSyn `494d6d4`／`a21e42c`、2026-10-30-followthrough の10回測定）は、走査部品に
`last_ptr`・`penultimateRef`（MOLDにはさらに `findByValueRef`）を含んでいた。現在の作業ツリー
（HEAD `7fcebff` ＋未コミットの変更、C1 版アダプター、escher-ts `4e7c4bc`）では走査部品は `nthNextRef` だけである。

## 状態

- RefSyn：HEAD `7fcebff` ＋未コミットの変更（`src/escher_bridge.rs`、`runtime/refsyn-escher-adapter.mjs` ほか）。
- アダプター：`runtime/refsyn-escher-adapter.mjs` sha256 `53be39fe…`（`adapter_copy.sha256`）。
- escher-ts：`4e7c4bc`（dist はそのまま使う）。Node v22.17.0、Apple M2（8コア）、Darwin 27.0.0。
- `run_payload`：`target/debug/examples/run_payload` sha256 `6c44dd5a…`（2026-11-24 13:20 に作業ツリーから作られたもの。
  `../2026-11-24-dll-paper-five/` と同じ）。セッション用の一時ディレクトリに写しを取り、それを使う。
- 計算機は測定専用ではない。別のセッションの `refsyn` サーバー（ポート3030）が動いている。この実験はサーバーを使わない。

## 対象

単方向リストの論文5メソッド：setAt、append、prepend、insert、popBack。

双方向リストの5メソッド（`../2026-11-24-dll-paper-five/`）は**扱わない**。理由（実行前の判断）：
- この符号化の出力は `Pair[値フィールド列, 参照フィールド列]` の2成分で、`prev` の列を入れる場所がない。
  3成分の組を作る部品と型を新たに足す必要がある。
- 双方向版には「論文の実演」に当たる固定の実演がない（173通りの掃引で、実演は参照実装から生成した編集列）。
  全状態変換PBEの入出力例は、Kanon の要求から状態を再生して作り直す必要がある。
- どちらも符号化と課題の新規設計で、「既存の符号化がそのまま使える」範囲を超える。

## 実演（両手法で同じ）

- MOLD：`tests/recordings/<method>/request.json`（Kanon での記録。sha256 は `../2026-10-14-fresh-recording/<method>/raw_request.json` と同一）。
  実演の数：setAt 3、append 3、prepend 2、insert 3、popBack 2。
- 全状態変換PBE：論文と同じ課題 `../2026-10-30-baseline-recheck/tasks_list.json` の入出力例（旧版の記録から生成）。
  旧版の記録と今回の記録で、13件の呼出しの引数・事前状態・事後状態・返り値が一致することは
  `../2026-10-14-fresh-recording/baseline_spec_check.json` で確認済み（今回は再確認しない）。

## 全状態変換PBEの課題（`make_tasks.mjs` → `tasks.json`、`tasks_rec.json`）

符号化は論文どおり：入力はレシーバ `thisRef`、オブジェクト列 `nodeHeap`、値フィールド列 `fHeap`、参照フィールド列 `gHeap`、
メソッド引数 `arg0`・`arg1`。出力は `Pair[List[Int], List[Ref]]`。prepend の返り値は別の課題。

`tasks_list.json` からの変更：
1. 走査部品は `nthNextRef` だけ（`last_ptr`・`penultimateRef` を除く。`findByValueRef` は元からない）。
2. 状態の符号化を `../2026-11-04-environment-audit/make_field_tasks.mjs` と同じにそろえる
   （`f: Ref[Int]`、`nodeHeap` の各オブジェクトが `{ f: 位置, g: gHeap の値 }` を持つ）。
   insert の課題はオブジェクトが空で、再帰の尺度が測れないため。フィールド読取り部品は与えないので、変種 W には影響しない見込み。
3. 成否判定に使う6課題だけ（各メソッドの Pair、prepend の返り値）。補助課題（値列・参照列の個別）は実行しない。

部品（全課題共通）：`isNull`、`equal`、`and`、`or`、`not`、`isZero`、`isNonNeg`、`zero`、`inc`、`dec`、
`head`、`tail`、`cons`、`nil`、`concat`、`insert`、`length`、`nthNextRef`（参照ヒープ用の JS 移植）、
`storeAtRef`、`freshRefFromHeap`、`pairHeap`（返り値課題にはない）。escher-ts が自動で足す `new_Obj`・`Obj_f`・`Obj_g`
は元の課題と同じく残る。フィールド読取り部品（`fOf`・`gOf` など）は元の課題と同じく与えない。

探索の経路は MOLD の穴と同じにする：`prepareJsonSynthesisJob` → `withoutHeapEquality` → `synthesizeWithMeasures`
（`adapter_copy.mjs`：作業ツリーのアダプターの import パスを書き換え、export を1行足しただけの写し）。
論文の測定は `AscendRecSynthesizer` を直接呼び、`anyArgSmaller`（参照 ID による再帰の判定）だった。ここが論文と異なる。

### 変種

- **W（主）**：再帰なし。`refsynMeta` を与えないので尺度がなく、再帰呼出しは受理されない。
- **WR**：MOLD の穴と同じ再帰の支援。`refsynMeta`（`thisRef`、`nodeHeap`、ポインタフィールド `g`、整数引数）を与え、
  アダプターが試す尺度（`g` をたどって到達できる数／整数引数）で、課題の関数自身を再帰呼出しできる。
  ヒープ引数（`nodeHeap`・`fHeap`・`gHeap`）は不変。尺度ごとに時間制限いっぱいを使う（アダプターの仕様）ので、
  WR の1課題の上限は「尺度の数 × 制限時間」になる（setAt・append・prepend・insert は2尺度、popBack は1尺度）。

## 手書きの式（実行前に確認済み、`witnesses.json`）

コストは変数・定数・部品の適用・if を各1として数えた（論文の式で論文の値 10・11・2・32 を再現）。
「必要レベル」は if の各部分のコストの最大値（`maxCost` はこのレベルの上限）。

| メソッド | 式の形 | コスト | 必要レベル | 例を満たす | 一般に正しいか |
| --- | --- | ---: | ---: | --- | --- |
| setAt | `pairHeap(storeAtRef(F, nthNextRef(this, k=arg0), arg1), G)` | 10 | 10 | 3/3 | はい |
| prepend（状態） | 末尾への `insert` 2つ | 11 | 11 | 2/2 | はい |
| prepend（返り値） | `freshRefFromHeap(nodeHeap)` | 2 | 2 | 2/2 | はい |
| insert | 論文の式 | 32 | 32 | 3/3 | はい |
| insert | 同値の短い式（`length(storeAtRef(G,…))` を `length(G)` に） | 24 | 24 | 3/3 | はい |
| append | 論文の式の `last_ptr` を `nthNextRef(this, dec(length(nodeHeap)))` に置換 | 36 | 36 | 3/3 | ヒープのノードがすべてリスト上にあるときだけ |
| append | 同上の短い式 | 26 | 26 | 3/3 | 同上 |
| append（再帰、WR） | `isNull(next) ? 末尾に追加 : self(next, …)` | 39 | 20 | 3/3 | はい |
| popBack | 末尾直前を `nthNextRef(this, dec(dec(length(nodeHeap))))` で | 18 | 18 | **1/2** | — |
| popBack | 3つ先が null かで位置1・2を分ける（過適合） | 43 | 17 | 2/2 | いいえ |
| popBack（再帰、WR） | `isNull(next.next) ? this.g := null : self(next, …)` | 31 | 12 | 2/2 | はい |

- **append と popBack は、除いた部品なしでは一般の式を再帰なしで書けない。** 末尾・末尾直前を求めるには、リストの長さ
  （到達できるノードの数）が要るが、それを求める部品がない。append は「ヒープのノードがすべてリスト上にある」という
  仮定の下でだけ正しい式（26）が書け、実演はこの仮定を満たす。popBack の実演2は到達できないノードを含むので、
  この仮定の式も合わず、実演に合う式は過適合の分岐（43）しか見つけていない。
- そこで変種 WR（再帰あり）も実行する。WR では append・popBack の一般の式が書ける。
- コスト上限：論文の条件 (b) は「32、または手書きの式の最大コストがそれより高ければその値」。上の表で、各メソッドで
  例を満たす最も安い式の必要レベルは最大 26（append、W）なので、32 のままとする。
  条件 (a)（20）では、W の insert（24）と append（26）の式は上限を超える。

## MOLD 側

- `run_payload`（実演の読込みから全体検証まで）で `tests/recordings/<method>/request.json` を合成する。
- ランナーは `mold_runner.mjs`（`ESCHER_JS_RUNNER`）：既定の `scripts/run_escher.js` と同じくアダプターの
  `runRefsynTasks` を呼び、穴を1つずつ解いて時間を測るだけの薄い包み。穴の課題と時間を保存する。
- 成功：HTTP 200、すべての穴で式が得られ、全体検証が `passed`。
- 予算は環境変数 `ESCHER_TS_MAX_COST`・`ESCHER_TS_TIMEOUT_MS`・`ESCHER_TS_SEARCH_SIZE_FACTOR` で与える。
  (a) は環境変数なし（アダプターの既定値 20・2000・3）、(b) は 32・15000・3。
  `ESCHER_JS_PROCESS_TIMEOUT_MS=900000`（ランナー全体の打切りが結果を左右しないように）。

## 予算

| 名前 | maxCost | 制限時間 | searchSizeFactor | 備考 |
| --- | ---: | --- | ---: | --- |
| (a) 現在の既定値 | 20 | 尺度ごとに 2 s | 3 | MOLD の Kanon 経路と同じ |
| (b) 論文の比較条件 | 32 | 尺度ごとに 15 s | 3 | W では1課題 15 s（尺度は1つ） |

## 試行と記録（`run_all.py`）

- 10ラウンド。各ラウンドで、予算 (a)・(b) それぞれについて、MOLD・W・WR の5メソッドを1回ずつ。
  側の順はラウンドごとに回す（MOLD→W→WR、W→WR→MOLD、WR→MOLD→W …）。メソッドの順は固定。
- 1試行＝1プロセス（全状態変換は `node run_baseline.mjs`、MOLD は `run_payload`）。並列にはしない。
- 時間：全状態変換は課題ごとのプロセス内の時間（準備＋探索、尺度すべて）、メソッドはその和。
  MOLD は穴ごとのプロセス内の時間（準備＋探索＋翻訳）とその和、および `run_payload` 全体の経過時間。
- 毎試行の前に、アダプター・`run_escher.js`・`escher_bridge.rs`・escher-ts dist 全体・`run_payload` の写しの
  sha256 を開始時と比べ、変わっていたら止める。各試行の負荷（1分平均）を記録する。`caffeinate -i` の下で実行する。
- 成功の定義（論文と同じ）：メソッドの合成に必要なPBE問題（MOLD はすべての穴、全状態変換は Pair と返り値）の
  すべてで、入出力例を満たす式が制限内に得られた試行。10回中の成功回数を報告する。
- 得られた式が実演以外の入力で正しいか（過適合か）は主結果では検査しない。式は記録する。

## 予想（実行前）

- W：setAt・prepend は (a)(b) とも成功。insert は (a) では式が上限外、(b) では論文どおりタイムアウト。
  append は (a) では上限外、(b) は不明（論文では `last_ptr` ありでタイムアウト）。popBack は不明（過適合の式が要る）。
- WR：append・popBack の再帰式が得られるかは不明。尺度が2つあるので時間は W より長い。
- MOLD：5メソッドとも (a)(b) で成功（append・popBack は過適合の穴、tests/recordings/README.md）。

## 変更記録

- 2026-11-24 18:01〜18:23 JST に本実行（10ラウンド、300試行）を1回だけ行った。条件・スクリプトの変更はない。
  1ラウンド目の最初の行は配管の確認を兼ねたが、修正は要らなかった。固定したファイルのハッシュは全試行で不変（`pinned.json`）。
