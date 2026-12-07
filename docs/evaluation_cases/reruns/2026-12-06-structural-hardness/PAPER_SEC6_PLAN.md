# 第6節執筆方針の確定・構成設計・他節整合性監査

対象原稿：`/Users/taku/workspace/paint2026-yoshio/ja/`
根拠実験レポート：
- `DLNode` 全状態変換 PBE 対照実験：[2026-12-07 DLL REPORT.md](file:///Users/taku/workspace/kenkyu/proj-ref/refsyn/docs/evaluation_cases/reruns/2026-12-07-dll-whole-state-baseline/REPORT.md)
- 構造操作ベンチマーク：[2026-12-06 REPORT.md](file:///Users/taku/workspace/kenkyu/proj-ref/refsyn/docs/evaluation_cases/reruns/2026-12-06-structural-hardness/REPORT.md)
- 修論・発表質疑用パラメータ補足（本論文には含めない）：[2026-12-06 param-ablation MEMO.md](file:///Users/taku/workspace/kenkyu/proj-ref/refsyn/docs/evaluation_cases/reruns/2026-12-06-param-ablation/MEMO.md)

---

## 1. 執筆方針と用語規則（確定）

### 1.1 用語・文体の統一規則（第1〜4節との整合）
- `ポインタデータ構造` のような一般的でない造語を使わず、`リストや木などのデータ構造` または `データ構造` と書く。
- `未見入力テスト` ではなく、`実演外の入力に対する実行検査`（実演に含まれない入力例を実行して意図した更新か確かめる手順）を用いる。
- `証人（witness）` ではなく、`手書きの参照式` と書く。
- 実験スクリプト内部のラベル（`CORE_REJECT`, `SYNTH_FAIL`, `OVERFIT`, `GENERAL`, `MOLD-pt`, `passthrough`, `std`）は本文に出さず、日本語の説明で表現する。
- テスト総件数（666件など）を成果として強調しない。メソッド単位の成否（`18/18`, `10/10` 対 `0/10`）を示し、検査入力がどの過適合を排除するよう構成されているかを記述する。
- 句読点は全角コンマ `，` と全角ピリオド `．` に統一し、マクロ `\mold`，`\escher`，`\ascendrec` を用いる。一文一行とし、ダッシュおよび並列の中黒を避ける。

### 1.2 二つの研究上の問い（RQ）
1. **RQ1**：\mold は多様なデータ構造の更新メソッドを実演から合成できるか．
2. **RQ2**：実演から状態更新の構造を分離する場合と，事前状態から事後状態全体を一つの純粋関数として合成する場合では，探索結果がどのように異なるか．

### 1.3 投稿論文に含めない項目（確定）
- `escher-ts` 固有の探索パラメータやコスト規則のアブレーション（修論・質疑用の [MEMO.md](file:///Users/taku/workspace/kenkyu/proj-ref/refsyn/docs/evaluation_cases/reruns/2026-12-06-param-ablation/MEMO.md) に留める）。
- 第5節へのアダプタ詳細（ヒープ引数拘束・停止性尺度）の追記、および第4節の変更（6節執筆を優先し、既存節への変更は他節との直接的な矛盾解消に限定する）。
- 少数実演性の主張、実演不足に起因する基底ズレの議論、$N=5,6$ の一般論、SLL と DLL の全状態変換比較の重複、`splice`（アダプタ側の第2参照引数尺度未実装）。

---

## 2. 第6節（`ja/sections/evaluation.tex`）の構成とデータ

- **冒頭**：RQ1・RQ2 の提示。
- **6.1 評価方法**：
  - 対象データ構造とメソッド：双方向リスト `DLNode`（10操作）、循環双方向リスト `CircularDLNode`（3操作）、二分木 `TreeNode`（4操作）、親ポインタ付き二分木 `ParentTreeNode`（1操作）の計18操作、および適用境界の対照3操作（`reverse`, `bstInsert`, `swapNodes`）。
  - 実演外の入力に対する実行検査：実演外の長さ・深さ、有効な境界および内部添字・無相関な値、対象外の別オブジェクトを含む状態の4観点を設け、値とデータ構造の不変条件（双方向対称性・循環閉路・木と親リンク）を参照実装と照合する。
  - 全状態変換 PBE との比較設定：`DLNode` 10メソッドに一本化し、同一の逐次3呼び出し実演・探索器（\ascendrec）・フィールド読取り部品・2予算（`maxCost` 20 / 2秒 および `maxCost` 32 / 15秒）で比較する。手動走査部品 `nthNextRef` の有無と再帰有無を合わせた計8構成を評価し、両部品集合で10メソッドすべての手書きの参照式が実演および実演外入力に一致することを事前確認した。
- **6.2 多様なデータ構造に対する合成結果（RQ1）**：対象18操作すべて（18/18）が合成に成功し、実演外の入力でも参照実装と一致した。一方、対照3操作は前提から外れる境界で失敗・拒否された。
- **6.3 全状態変換 PBE との比較結果（RQ2）**：手書きの参照式は全10メソッドに存在するものの、全状態変換 PBE は8構成すべてで事後状態全体の合成が `0/10`（全試行が制限時間切れ；うち8操作は最小式レベルが上限32以下、2操作 `insertAfterAt`/`swapAdjacentAt` は必要レベル 41〜80 で上限超え）に終わった。同一実演を入力とした \mold は `10/10` すべてで合成し実演外入力に一致した（拡張予算下の中央値 `1.3秒`、既定予算下 `1.4秒`）。
- **6.4 考察と限界**（`\label{sec:discussion-ja}`）：
  1. 操作グラフの前提による限界（`reverse`, `bstInsert`）と対応の曖昧性（`swapAdjacentAt` は連結非対称で一意対応するのに対し、`swapNodes` は隣接混在の非同型および対称2成分の対応曖昧性＋2添字探索負荷で不成立）。
  2. 生成文と穴宣言を代入文の前に置く設計（第4.3節）のトレードオフ：観測的等価性による枝刈りと書換前参照の退避が成り立つ一方、書込文実行後のヒープ状態（既存構造変更後や新規ノード初期化後）を後続穴から読み出す多段階変形や引数付きコンストラクタを単一メソッド内で表せない（新規生成の初期化だけを前に出す局所修正では既存構造更新後の走査を解けず、本質的解消には書込ごとの中間状態受け渡しが必要）。
  3. 妥当性への脅威（構成的評価セット・実行検査と形式証明の差・状態表現と予算への依存性）。

---

## 3. 他節（概要・第1〜3節・第8節）との矛盾解消リスト

- **変更しない節**：第4節 `operation-graphs.tex`・第5節 `implementation.tex`・第7節 `related.tex`。
- **矛盾修正のみ行う節**：
  1. **`ja/sections/abstract.tex` (L6)**：「単方向リスト操作をはじめとする事例研究…」→ 双方向リストや木構造を含む複数データ構造の操作合成と全状態変換 PBE との比較で有効性を確認した旨へ更新。
  2. **`ja/sections/introduction.tex` (L170–172, L187)**：
     - 貢献箇条書きを「4種のデータ構造18操作および境界対照3操作の評価」「`DLNode` 10メソッドでの全状態変換 PBE との比較（比較手法は全件制限時間切れ、\mold は全件合成）」へ更新。
     - L187 の章立て紹介を `第~\ref{sec:evaluation-ja}節で評価と考察，` へ修正（`\label{sec:discussion-ja}` が第6.4節にあるため）。
  3. **`ja/sections/background.tex` (L189–209 `fig:workflow-generated-code-ja`)**：
     - 旧実装の `nthNextRef` 展開 (`while (cnt > 0)`) と `this.getNext(i, arg)` を、現行実装の純粋再帰 `getPrev(i, arg)` と先行穴を受け取る `getNext(i, arg, var_prev) { return var_prev.next; }` へ改め、第3節表 `tab:hole-input-environments`・第5節表 `tab:mold-components-ja` と一致させる。
  4. **`ja/sections/method.tex` (L136 脚注)**：
     - 旧 `nthNextRef`/`while` の説明を、自己再帰呼び出しと先行穴 `var_prev` の利用を説明する脚注へ書き換える。
  5. **`ja/sections/conclusion.tex` (L5–14)**：
     - 第6節の確定結果（複数データ構造の18操作合成および `DLNode` 10操作の比較結果）を簡潔に追記する。
