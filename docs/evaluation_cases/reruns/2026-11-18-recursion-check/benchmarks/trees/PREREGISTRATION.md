# 木での C1 実験：実行前に決めたこと（2026-11-18、実行前に記録）

この文書は、木の課題を一度も実行する前に書いた。実行後に変えた点は、末尾の「変更記録」にだけ書く。

## 採用規則（固定）

成功した候補のうち、コスト最小を採る。同点なら最小レベル、それも同点ならフィールド集合の列挙順で先のもの。
列挙順は、フィールドの宣言順 `left`、`right`、`parent` のビット順：`{left}`、`{right}`、`{left,right}`、`{parent}`、`{left,parent}`、`{right,parent}`、`{left,right,parent}`。

## 判定

- C1：上の7集合それぞれで、集合に沿った到達ノード数が狭義に減ることを要求する。ヒープ引数は `prepareJsonSynthesisJob` の推定した不変引数。
- 比較用：`id`（既存の `anyArgSmaller`、不変引数は同じ）と `path`。
- 対照：減少判定なしで合成する。予算内で解が存在するかを見るためだけに使い、提案ではない。

## 探索予算

`maxCost=30`、`searchSizeFactor=3`、`timeoutMs=1000`（1集合あたり）。
dllist の `maxCost=20` から上げたのは、左右の子への再帰呼出しを二つ含む式が、実行前の見積もりでコスト20を超えるため。全判定で同じ値を使う。
C1 の時間は全7集合の合計で、`id`・`path` は1回分である。予算が7倍違う点を明記して比べる。

## 課題（7件）

クラス `TreeNode`：`value: Ref[Int]`、`left`、`right`、`parent: Ref[TreeNode]`。

| 課題 | 返り値 | 必要と予想する集合 | 部品 |
| --- | --- | --- | --- |
| rootRef | 参照 | `{parent}` | isNull |
| depth | Int | `{parent}` | isNull, zero, inc |
| leftmostRef | 参照 | `{left}` | isNull |
| rightmostRef | 参照 | `{right}` | isNull |
| treeSize | Int | `{left,right}` | isNull, zero, inc, add |
| treeSum | Int | `{left,right}` | isNull, zero, add |
| containsValue(target) | Bool | `{left,right}` | isNull, isValueEqTarget, or |

中心は後ろの3件で、一つの尺度に二つのフィールドを含めないと減少が言えない。

## 実演

全課題で同じ木を使う。ID は前順（根が0）。

- T1（5ノード）：根 a、a.left=b、a.right=c、b.left=d、c.right=e
- T2（4ノード）：根 a、a.right=b、b.left=c、c.right=d
- T3（1ノード）
- null

各木のすべてのノードを `this` とする実演を入れる（escher-ts は再帰呼出しの結果を実演から引くので、部分木で閉じている必要がある）。containsValue は、T1 と T2 について、木の中にある target とない target の二通りを入れる。

## 評価用入力

課題ごとに300入力（seed 20261121）。1〜12ノード。形は左に偏った鎖、右に偏った鎖、無作為な二分木を同じ割合で作り、ID の並びは乱数、`this` は無作為なノード（1割は null）。期待値はオラクル（JS で直接計算）。
候補が食い違う入力を問い合わせる規則は、別の300入力（seed 20261122）からだけ問い合わせる。補助の結果として報告する。

## 評価後に規則を変えた場合

その課題は開発用に移し、主結果から外す。

## 変更記録

- 主結果（`results.json`）を得たあと、`run.mjs` に開発用の環境変数（`DEV`、`TASKS`、`CHECKS`、`TIMEOUT_MS`、`OUTFILE`）を足した。指定しなければ、上の条件と同じ動作になる。主結果の採用規則、判定、予算、実演、評価用入力は変えていない。
- 開発用の実行（実演の追加、タイムアウトの延長、`admit.mjs`）は README で主結果と分けて報告する。
- 主結果のあと、`run.mjs` に `NULLS`（各実演の木のヒープで null の `this` を足す）と、到達レベルの記録を足した。指定しなければ、主結果と同じ動作になる。`manual.mjs` は探索を使わない開発用の確認である。
