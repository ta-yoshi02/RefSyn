# 2026-12-06 構造特化ベンチマークスイート実験レポート（50メソッド / 300実行）

## 1. 実験の目的・設定・厳密監査方針

- **目的**: 算術演算・複雑な bool 条件探索を排し、「ヒープ構造の張り替え・走査・境界条件・操作対応」という RefSyn の本質的強みと限界を 5 群 50 メソッドで徹底検証する。
- **主軸**: `passthrough`（`ESCHER_TS_FREE_PASSTHROUGH=1`, `/tmp/refsyn-passthrough-runner.mjs`）と `std` の完全対照（全 50 メソッド × `N=2, 3, 4` = 300 実行）。
- **予算設定**: `ESCHER_TS_MAX_COST=20`, `ESCHER_TS_TIMEOUT_MS=15000`（`passthrough`）/ `12000`（`std`）, `ESCHER_JS_MAX_OLD_SPACE_MB=4096`, `ESCHER_JS_PROCESS_TIMEOUT_MS=90000`, `max_workers=4`。
- **未見テスト自己検証**: `heldout_eval.mjs --self-test` にて全 50 メソッドの参照実装が `core`・`edge` 全テストを通過することを確認済み。
- **⚠️ 偽陽性排除のための厳密監査**: 未見テストを通過した **すべての `GENERAL` / `GENERAL_PRECOND` 解** について、実際の合成コード（rendered / JS）を走査し、`dec^k` ハック・引数スワップ・暗黙コンポーネント（`leInt`, `trueConst`, `falseConst`, `loadInt`）の悪用・非一般化分岐を検査した。

## 2. 全体サマリー（Raw 判定 vs 厳密監査後 True GENERAL）

- **総実行数**: **300 回**（50 メソッド × `N=2, 3, 4` × `{passthrough, std}`）

| Mode | N | Total | GENERAL (Raw) | **True GEN (Sem. Valid)** | Clean GEN | DeadSlotSub | FalsePos | PRECOND | OVERFIT | SYNTH_FAIL | CORE_REJECT | Sem. GEN率 | GEN+PRE率 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| passthrough | 2 | 50 | 15 | **15** | 15 | 0 | 0 | 4 | 22 | 0 | 9 | 30.0% | 38.0% |
| passthrough | 3 | 50 | 27 | **27** | 27 | 0 | 0 | 6 | 7 | 1 | 9 | 54.0% | 66.0% |
| passthrough | 4 | 50 | 29 | **29** | 29 | 0 | 0 | 6 | 3 | 3 | 9 | 58.0% | 70.0% |
| std | 2 | 50 | 8 | **8** | 8 | 0 | 0 | 2 | 31 | 0 | 9 | 16.0% | 20.0% |
| std | 3 | 50 | 10 | **10** | 10 | 0 | 0 | 4 | 27 | 0 | 9 | 20.0% | 28.0% |
| std | 4 | 50 | 22 | **22** | 17 | 5 | 0 | 5 | 13 | 1 | 9 | 44.0% | 54.0% |

## 3. 5群別成績（50/50 対照, `N<=4` Best）

| 群 | 件数 | std(N=2) GEN | std(N<=4) GEN (PRE込) | pt(N=2) GEN | pt(N=3) GEN | pt(N<=4) True GEN (PRE込) | Combined True GEN (PRE込) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `1_btree_struct` | 15 | 7/15 | 14/15 (15/15) | 7/15 | 13/15 | 14/15 (15/15) | 14/15 (15/15) |
| `2_swap_move_split` | 14 | 1/14 | 5/14 (7/14) | 5/14 | 7/14 | 7/14 (9/14) | 7/14 (9/14) |
| `3_asymmetry_circular_order` | 12 | 0/12 | 1/12 (2/12) | 3/12 | 5/12 | 7/12 (9/12) | 7/12 (9/12) |
| `4_two_object_arg` | 4 | 0/4 | 2/4 (2/4) | 0/4 | 2/4 | 2/4 (2/4) | 2/4 (2/4) |
| `5_fundamental_limits` | 5 | 0/5 | 0/5 (1/5) | 0/5 | 0/5 | 0/5 (1/5) | 0/5 (1/5) |
| **TOTAL** | **50** | **8/50** | **22/50 (27/50)** | **15/50** | **27/50** | **30/50 (36/50)** | **30/50 (36/50)** |

## 4. 全 `GENERAL` / `GENERAL_PRECOND` 解の厳密コード監査結果

- 検査対象: **`GENERAL` / `GENERAL_PRECOND` 全 138 実行**。
- **偽陽性 (`FALSE_POS_GENERAL`)**: **0 件**。
- **注意フラグ検出 (`flags` 非空、正当な基底/暗黙読取含む)**: **13 件**。

| Mode | Method | N | Raw | Audited | 監査フラグ | 問題コード抜粋 |
|---|---|---:|---|---|---|---|
| passthrough | `dll_moveNodeToFront` | 2 | GENERAL_PRECOND | **GENERAL_PRECOND** | moveNodeToFront_h0: nested dec(dec(...)) | `moveNodeToFront_h0(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<D` |
| passthrough | `dll_moveNodeToFront` | 3 | GENERAL_PRECOND | **GENERAL_PRECOND** | moveNodeToFront_h0: nested dec(dec(...)) | `moveNodeToFront_h0(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<D` |
| passthrough | `cdll_moveNodeToFront` | 3 | GENERAL_PRECOND | **GENERAL_PRECOND** | moveNodeToFront_h0: nested dec(dec(...)) | `moveNodeToFront_h0(@thisRef: Ref[Object<CDLNode>], @nodeHeap: List[Object<CDLNode>], @nextHeap: List[Object<CDLNode>], @prevHeap: List[Objec` |
| passthrough | `dll_moveNodeToFront` | 4 | GENERAL_PRECOND | **GENERAL_PRECOND** | moveNodeToFront_h0: nested dec(dec(...)) | `moveNodeToFront_h0(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<D` |
| passthrough | `cdll_moveNodeToFront` | 4 | GENERAL_PRECOND | **GENERAL_PRECOND** | moveNodeToFront_h0: nested dec(dec(...)) | `moveNodeToFront_h0(@thisRef: Ref[Object<CDLNode>], @nodeHeap: List[Object<CDLNode>], @nextHeap: List[Object<CDLNode>], @prevHeap: List[Objec` |
| std | `dll_moveNodeToFront` | 3 | GENERAL_PRECOND | **GENERAL_PRECOND** | moveNodeToFront_h0: nested dec(dec(...)) | `moveNodeToFront_h0(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<D` |
| std | `bt_graftLeftmost` | 4 | GENERAL | **VALID_DEAD_SLOT_SUB** | graftLeftmost_h0: obj arg @sub got @thisRef | `graftLeftmost_h0(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode` |
| std | `bt_graftRightmost` | 4 | GENERAL | **VALID_DEAD_SLOT_SUB** | graftRightmost_h0: obj arg @sub got @thisRef | `graftRightmost_h0(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNod` |
| std | `dll_moveNodeToFront` | 4 | GENERAL_PRECOND | **GENERAL_PRECOND** | moveNodeToFront_h0: nested dec(dec(...)) | `moveNodeToFront_h0(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<D` |
| std | `sll_insertAfterAt_targetFirst` | 4 | GENERAL | **VALID_DEAD_SLOT_SUB** | insertAfterAt_h0: non-index param @v mutated to @i | `insertAfterAt_h0(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @v` |
| std | `cdll_moveNodeToFront` | 4 | GENERAL_PRECOND | **GENERAL_PRECOND** | moveNodeToFront_h0: nested dec(dec(...)) | `moveNodeToFront_h0(@thisRef: Ref[Object<CDLNode>], @nodeHeap: List[Object<CDLNode>], @nextHeap: List[Object<CDLNode>], @prevHeap: List[Objec` |
| std | `sll_concat` | 4 | GENERAL | **VALID_DEAD_SLOT_SUB** | concat_h0: obj arg @other got @thisRef | `concat_h0(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @other: Ref[Object` |
| std | `dll_concat` | 4 | GENERAL | **VALID_DEAD_SLOT_SUB** | concat_h0: obj arg @other got @thisRef | `concat_h0(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<DLNode>], ` |

## 5. 暗黙注入コンポーネント（`leInt`, `trueConst`, `falseConst`, `loadInt`）出現監査

| Component | 全300実行出現数 | GEN/PRECOND内出現 | OVERFIT内出現 | 代表例 |
|---|---:|---:|---:|---|
| `leInt` | 1 | 0 | 1 | `bst_setByKey`(std,N=4,OVERFIT) |
| `trueConst` | 0 | 0 | 0 | - |
| `falseConst` | 0 | 0 | 0 | - |
| `loadInt` | 11 | 3 | 7 | `sll_swapValAt_ne`(passthrough,N=2,OVERFIT), `dll_swapValAt`(passthrough,N=2,OVERFIT), `sll_swapValAt_ne`(passthrough,N=3,GEN), `dll_swapValAt`(passthrough,N=3,GEN), `sll_swapValAt_ne`(passthrough,N=4,GEN) |

## 6. 実演数 N スケーリング推移 (`N=2 → 3 → 4`)

### `passthrough` 推移

| 推移 (`N=2 → 3 → 4`) | 件数 |
|---|---:|
| `GEN → GEN → GEN` | 15 |
| `OVERFIT → GEN → GEN` | 11 |
| `C_REJ → C_REJ → C_REJ` | 9 |
| `PRECOND → PRECOND → PRECOND` | 4 |
| `OVERFIT → OVERFIT → GEN` | 3 |
| `OVERFIT → OVERFIT → OVERFIT` | 3 |
| `OVERFIT → PRECOND → PRECOND` | 2 |
| `OVERFIT → GEN → S_FAIL` | 1 |
| `OVERFIT → S_FAIL → S_FAIL` | 1 |
| `OVERFIT → OVERFIT → S_FAIL` | 1 |

### `std` 推移

| 推移 (`N=2 → 3 → 4`) | 件数 |
|---|---:|
| `OVERFIT → OVERFIT → OVERFIT` | 13 |
| `OVERFIT → OVERFIT → GEN` | 12 |
| `C_REJ → C_REJ → C_REJ` | 9 |
| `GEN → GEN → GEN` | 8 |
| `PRECOND → PRECOND → PRECOND` | 2 |
| `OVERFIT → GEN → GEN` | 2 |
| `OVERFIT → PRECOND → PRECOND` | 2 |
| `OVERFIT → OVERFIT → S_FAIL` | 1 |
| `OVERFIT → OVERFIT → PRECOND` | 1 |

- **`N=2` で `passthrough` のみ True `GENERAL` に到達**: **7 件** -> `sll_swapAdjacentAfterAt`, `dll_swapAdjacentAt`, `sll_splitAfterAt`, `dll_splitAfterAt`, `sll_insertAfterAt_tailEdge`, `sll_insertAfterAt_targetFirst`, `sll_insertAfterAt_createdFirst`

## 7. 全50メソッド結果一覧と「検証対象・合成器について言える知見」

| # | 群 | Method | op | std N2 | std N3 | std N4 | pt N2 | pt N3 | pt N4 | 検証されている性質と合成器について言えること |
|---:|---|---|---:|---|---|---|---|---|---|---|
| 1 | `1_btree_struct` | `bt_rotateLeft` | 3 | GEN | GEN | GEN | GEN | GEN | GEN | **検証**: 局所右回転逆操作（左回転）の参照張替え。**知見**: 固定長3穴（非再帰）で安定合成。t1.left=null の境界テストも通過。 |
| 2 | `1_btree_struct` | `bt_rotateRight` | 3 | GEN | GEN | GEN | GEN | GEN | GEN | **検証**: 局所左回転逆操作（右回転）の参照張替え。**知見**: 固定長3穴（非再帰）で安定合成。t1.right=null の境界テストも通過。 |
| 3 | `1_btree_struct` | `bt_rotateLeftRight` | 5 | GEN | GEN | GEN | GEN | GEN | GEN | **検証**: AVL LR二重回転（5穴・4書込+返り値）の合成可能性。**知見**: 非再帰5穴は2重回転でもコスト4以内で完全に一般化。 |
| 4 | `1_btree_struct` | `bt_rotateRightLeft` | 5 | GEN | GEN | GEN | GEN | GEN | GEN | **検証**: AVL RL二重回転（5穴・4書込+返り値）の合成可能性。**知見**: LR回転と完全対称に非再帰5穴を一般化。 |
| 5 | `1_btree_struct` | `bt_rotateLeftAtLeftChild` | 3 | GEN | GEN | GEN | GEN | GEN | GEN | **検証**: 部分木位置指定の左回転（親ポインタなし）。**知見**: this.left 起点の4穴参照解決を非再帰で合成。 |
| 6 | `1_btree_struct` | `bt_rotateLeftAtLeftmostParent` | 3 | OVERFIT | OVERFIT | GEN(R1) | OVERFIT | OVERFIT | GEN(R1) | **検証**: 最左親までの走査＋左回転の複合（isNull(leftOf^3) 要）。**知見**: leftOf が3引数でコスト4のため条件 isNull(leftOf^3) が高コストとなり、予算内到達可否が分水嶺。 |
| 7 | `1_btree_struct` | `pt_rotateLeft` | 6 | PRECOND | PRECOND | PRECOND | PRECOND | PRECOND | PRECOND | **検証**: 親ポインタ付き二分木 PTNode の左回転（6操作・5更新）。**知見**: b!=null では parent 整合を含め完全合成。b=null では直鎖雛形の b.parent=t0 により GENERAL_PRECOND 化。 |
| 8 | `1_btree_struct` | `pt_insertLeftmost` | 5 | OVERFIT | OVERFIT | GEN(R1) | OVERFIT | GEN(R1) | GEN(R1) | **検証**: 親ポインタ付き二分木での最左挿入（3ポインタフィールド）。**知見**: left/right/parent の7尺度探索下でも1再帰穴で合成可否とタイムアウト挙動を検証。 |
| 9 | `1_btree_struct` | `bt_swapChildren` | 2 | GEN | GEN | GEN | GEN | GEN | GEN | **検証**: 左右子ポインタ交換（同親・異フィールド書込）。**知見**: フィールド名が left/right で異なるため同型曖昧性なく一般化。 |
| 10 | `1_btree_struct` | `bt_swapChildrenAtLeftmost` | 2 | OVERFIT | OVERFIT | GEN(R1) | OVERFIT | GEN(R1) | GEN(R1) | **検証**: 最左ノード探索後の左右子交換（addEdge+deleteEdge）。**知見**: 最左走査穴＋right参照穴の2穴に分解され一般化。 |
| 11 | `1_btree_struct` | `bt_detachLeftmost` | 1 | OVERFIT | GEN(R1) | GEN(R1) | OVERFIT | GEN(R1) | GEN(R1) | **検証**: 最左親探索（isNull(leftOf^2) コスト8）＋左子切断。**知見**: 単方向走査で孫null判定がコスト8（leftOf が3引数のため）となり探索予算の境界を測定。 |
| 12 | `1_btree_struct` | `bt_detachRightmost` | 1 | OVERFIT | GEN(R1) | GEN(R1) | OVERFIT | GEN(R1) | GEN(R1) | **検証**: 最右親探索（isNull(rightOf^2) コスト8）＋右子切断。**知見**: bt_detachLeftmost の右対称検証（左対称バイアスの有無を確認）。 |
| 13 | `1_btree_struct` | `bt_promoteLeftChild` | 4 | GEN | GEN | GEN | GEN | GEN | GEN | **検証**: 左子昇格（L.right=R + 元根の左右切断）。**知見**: 3参照穴の非再帰結合として一般化。 |
| 14 | `1_btree_struct` | `bt_graftLeftmost` | 1 | OVERFIT | OVERFIT | GEN*(R1) | OVERFIT | GEN(R1) | GEN(R1) | **検証**: 第2木引数 sub の最左接木（2木参照引数）。**知見**: sub が再帰不要（cost 1）のため最左走査1本で一般化。 |
| 15 | `1_btree_struct` | `bt_graftRightmost` | 1 | OVERFIT | OVERFIT | GEN*(R1) | OVERFIT | GEN(R1) | GEN(R1) | **検証**: 第2木引数 sub の最右接木（2木参照引数）。**知見**: 左右対称構造での安定性を確認。 |
| 16 | `2_swap_move_split` | `sll_swapFirstTwo` | 3 | GEN | GEN | GEN | GEN | GEN | GEN | **検証**: SLL先頭2ノード交換（固定位置・返り値あり）。**知見**: len=2境界を含む全域で一般化。 |
| 17 | `2_swap_move_split` | `dll_swapFirstTwo` | 6 | PRECOND | PRECOND | PRECOND | PRECOND | PRECOND | PRECOND | **検証**: DLL先頭2ノード交換（d2.prev=d0 の前提制約）。**知見**: len>=3では一般化するが、len=2境界では d2.prev が null 参照エラーとなり GENERAL_PRECOND。 |
| 18 | `2_swap_move_split` | `sll_swapAdjacentAfterAt` | 3 | OVERFIT | OVERFIT | GEN(R1) | GEN(R1) | GEN(R1) | GEN(R1) | **検証**: SLLの i+1, i+2 隣接交換（i=0境界回避版）。**知見**: p起点の先頭書込順により再帰穴1本（i走査）＋非再帰3穴で一般化。 |
| 19 | `2_swap_move_split` | `dll_swapAdjacentAt` | 6 | OVERFIT | OVERFIT | GEN(R1) | GEN(R1) | GEN(R1) | GEN(R1) | **検証**: DLLの内部隣接交換 (1 <= i <= len-3)。**知見**: prev/next の双方向6書込でも p(i-1) への1再帰穴から全参照を導出可能。 |
| 20 | `2_swap_move_split` | `sll_swapAdjacentAt` | 3 | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | **検証**: SLLの i=0 と i>0 混在隣接交換。**知見**: i=0（2書込+return）と i>0（3書込・void）が操作グラフ非同型となり CORE_REJECT。 |
| 21 | `2_swap_move_split` | `sll_swapValAt_ne` | 2 | OVERFIT | OVERFIT | S_FAIL | OVERFIT | GEN(R3) | GEN(R3) | **検証**: SLLの2添字値交換 (i != j のみ)。**知見**: 独立2添字 (i, j) それぞれの走査・値読取を含め passthrough で一般化するか std との差を検証。 |
| 22 | `2_swap_move_split` | `sll_swapValAt_eqMix` | 2 | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | **検証**: SLLの2添字値交換（i == j 混在）。**知見**: i==j が無操作（0書込）となり i!=j（2書込）と非同型のため CORE_REJECT。 |
| 23 | `2_swap_move_split` | `dll_swapValAt` | 2 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | GEN(R3) | S_FAIL | **検証**: DLLの2添字値交換 (i != j のみ)。**知見**: DLLの追加フィールド(prevHeap)下での2添字走査コスト増の影響を検証。 |
| 24 | `2_swap_move_split` | `sll_swapNodes` | 3 | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | **検証**: SLLの2ノード交換（隣接 j=i+1 と非隣接 j>i+1 混在）。**知見**: 隣接(3書込)と非隣接(4書込)で操作グラフが非同型となり CORE_REJECT。 |
| 25 | `2_swap_move_split` | `sll_swapNodes_nonAdj` | 4 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | S_FAIL | S_FAIL | **検証**: SLLの非隣接2ノード交換 (1<=i, i+3<=j<=len-2)。**知見**: i, j にまたがる複数再帰穴（p1, b, p2）の探索限界を検証。 |
| 26 | `2_swap_move_split` | `dll_moveNodeToFront` | 6 | OVERFIT | PRECOND(R1) | PRECOND(R1) | PRECOND(R1) | PRECOND(R1) | PRECOND(R1) | **検証**: DLL指定位置ノードの先頭移動 (2<=i<=len-2 実演)。**知見**: 実演上で i=1 を避けると基底条件が isZero(dec(dec(i))) になり i=1 で GENERAL_PRECOND になるか検証。 |
| 27 | `2_swap_move_split` | `dll_moveNodeToTail` | 5 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | OVERFIT | OVERFIT | **検証**: DLL指定位置ノードの末尾移動（i走査＋tail走査の2独立再帰）。**知見**: スカラー減算再帰(i)と到達可能数減算再帰(tail)の2独立再帰が1メソッド内で成立するか検証。 |
| 28 | `2_swap_move_split` | `sll_splitAfterAt` | 2 | OVERFIT | OVERFIT | GEN(R1) | GEN(R1) | GEN(R1) | GEN(R1) | **検証**: SLL指定位置後での分割（next=null + 後半返却）。**知見**: write後return順により hole0=ni(再帰), hole1=ni.next(非再帰) で一般化。 |
| 29 | `2_swap_move_split` | `dll_splitAfterAt` | 3 | OVERFIT | OVERFIT | GEN(R1) | GEN(R1) | GEN(R1) | GEN(R1) | **検証**: DLL指定位置後での分割（双方向切断 + 後半返却）。**知見**: SLL同様に1再帰穴＋非再帰穴で双方向分割が一般化。 |
| 30 | `3_asymmetry_circular_order` | `sll_insertAfterAt_withTail` | 5 | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | **検証**: SLL末尾挿入混在の実演（操作グラフ同型性）。**知見**: 直鎖JSでは X.next=null が通る一方、操作グラフ上は X.next 記述欠落（2書込 vs 3書込）により SLL でも CORE_REJECT。 |
| 31 | `3_asymmetry_circular_order` | `dll_insertAfterAt_withTail` | 7 | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | **検証**: DLL末尾挿入混在の実演（操作グラフ同型性）。**知見**: 末尾では d_next.prev=X が消滅するため3書込 vs 5書込となり CORE_REJECT。 |
| 32 | `3_asymmetry_circular_order` | `sll_insertAfterAt_tailEdge` | 5 | OVERFIT | OVERFIT | OVERFIT | GEN(R2) | GEN(R2) | GEN(R2) | **検証**: SLL末尾挿入の実行時境界耐性（中間実演→末尾未見テスト）。**知見**: 中間実演から得た hole1=cur.next が末尾でも null を返し実行時通過（GENERAL）。 |
| 33 | `3_asymmetry_circular_order` | `dll_insertAfterAt_tailEdge` | 7 | OVERFIT | OVERFIT | OVERFIT | PRECOND(R1) | PRECOND(R1) | PRECOND(R1) | **検証**: DLL末尾挿入の実行時境界耐性（中間実演→末尾未見テスト）。**知見**: hole2.prev=created0 が末尾で null 参照エラーを起こし GENERAL_PRECOND（SLLとの非対称性）。 |
| 34 | `3_asymmetry_circular_order` | `dll_removeAt_withBoundary` | 2 | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | **検証**: DLL削除での i=0 / i=len-1 / 内部 混在。**知見**: 先頭(1書込+ret)・末尾(1書込)・内部(2書込)で非同型となり CORE_REJECT。 |
| 35 | `3_asymmetry_circular_order` | `sll_insertAfterAt_targetFirst` | 5 | OVERFIT | OVERFIT | GEN*(R1) | GEN(R1) | GEN(R1) | GEN(R1) | **検証**: 操作順の影響：既存ノード書込先 (p.next=X; X.next=nxt; X.val=v)。**知見**: template.rs:73-84 により p が hole0 に束縛され nxt=nextOf(hole0) となり再帰穴1本で済む。 |
| 36 | `3_asymmetry_circular_order` | `sll_insertAfterAt_createdFirst` | 5 | OVERFIT | OVERFIT | OVERFIT | GEN(R2) | GEN(R2) | GEN(R2) | **検証**: 操作順の影響：新規ノード書込先 (X.val=v; X.next=nxt; p.next=X)。**知見**: template.rs:73-84 により nxt が先に hole1 に束縛され、SLL逆走不可のため p も再帰し再帰穴2本に増加。 |
| 37 | `3_asymmetry_circular_order` | `cdll_insertAfterAt` | 7 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | GEN(R1) | GEN(R1) | **検証**: 循環DLLの任意位置後挿入（i=0 と末尾折返し含む）。**知見**: 循環構造により null 境界が消滅し i=0〜len-1 全域で同型かつ一般化。 |
| 38 | `3_asymmetry_circular_order` | `cdll_insertBeforeAt` | 7 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | OVERFIT | GEN(R1) | **検証**: 循環DLLの任意位置前挿入（i=0 で prev 折返し含む）。**知見**: i=0 でも prevOf(this) に帰着でき、境界分岐なしで一般化。 |
| 39 | `3_asymmetry_circular_order` | `cdll_removeAt` | 2 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | OVERFIT | GEN(R1) | **検証**: 循環DLLの削除 (1<=i<=len-1, 末尾削除含む)。**知見**: DLLで失敗する末尾削除(i=len-1)が循環性により内部削除と同型になり一般化。 |
| 40 | `3_asymmetry_circular_order` | `cdll_moveNodeToFront` | 7 | OVERFIT | OVERFIT | PRECOND(R1) | OVERFIT | PRECOND(R1) | PRECOND(R1) | **検証**: 循環DLLでの任意位置ノード先頭移動 (2<=i<=len-3 実演)。**知見**: 末尾が prevOf(this) で O(1) 取得できる利点と、i=1 別名除外による基底過適合(dec^2)の双方を観測。 |
| 41 | `3_asymmetry_circular_order` | `csll_insertAfterAt` | 5 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | GEN(R2) | GEN(R2) | **検証**: 循環SLLの任意位置後挿入（末尾折返し含む）。**知見**: 循環性により末尾挿入も通常挿入と同型になり一般化。 |
| 42 | `4_two_object_arg` | `sll_concat` | 1 | OVERFIT | OVERFIT | GEN*(R1) | OVERFIT | GEN(R1) | GEN(R1) | **検証**: 2オブジェクト参照引数 SLL 連結 (this.concat(other))。**知見**: this末尾走査1再帰＋other直接参照で一般化。 |
| 43 | `4_two_object_arg` | `dll_concat` | 2 | OVERFIT | OVERFIT | GEN*(R1) | OVERFIT | GEN(R1) | GEN(R1) | **検証**: 2オブジェクト参照引数 DLL 連結 (this.concat(other))。**知見**: 双方向接続でも this 末尾走査1再帰で一般化。 |
| 44 | `4_two_object_arg` | `sll_spliceAfterAt_ge2` | 2 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | OVERFIT | OVERFIT | **検証**: other(長さ>=2) の SLL スプライス（this i番目＋other 末尾）。**知見**: 停止性尺度が thisRef の reachableCount とスカラー減算のみのため、len(other)>len(this) で unsound/合成不能になる原理的制約を実証。 |
| 45 | `4_two_object_arg` | `dll_spliceAfterAt_ge2` | 4 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | OVERFIT | OVERFIT | **検証**: other(長さ>=2) の DLL スプライス（this i番目＋other 末尾）。**知見**: SLL同様に第2参照引数の独立長走査が停止性尺度で表現できない制約を確認。 |
| 46 | `5_fundamental_limits` | `bst_insertLeaf` | 4 | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | **検証**: BST葉挿入（書込フィールド .left/.right 分岐）。**知見**: 書込先フィールドが入力値により変わるため操作グラフ非同型となり CORE_REJECT。 |
| 47 | `5_fundamental_limits` | `bst_setByKey` | 2 | OVERFIT | OVERFIT | OVERFIT | OVERFIT | OVERFIT | S_FAIL | **検証**: BSTキー探索更新（2分岐再帰の制御構造）。**知見**: 1再帰式内での左右2分岐再帰が予算内で解けるかの限界対照。 |
| 48 | `5_fundamental_limits` | `sll_moveHeadToTail_withLen2` | 3 | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | **検証**: SLL先頭→末尾移動（長さ2込み実演）。**知見**: 長さ2で tail==n1 の頂点別名衝突が起き、2頂点 vs 3頂点で CORE_REJECT。 |
| 49 | `5_fundamental_limits` | `sll_moveHeadToTail_ge3` | 3 | OVERFIT | PRECOND(R1) | PRECOND(R1) | OVERFIT | PRECOND(R1) | PRECOND(R1) | **検証**: SLL先頭→末尾移動（長さ>=3のみ実演）。**知見**: 別名衝突を除けば長さ>=3では一般化するが、長さ2で null 参照エラーとなり GENERAL_PRECOND。 |
| 50 | `5_fundamental_limits` | `sll_reverse` | 3 | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | C_REJ | **検証**: SLL反転（データ構造サイズ依存の可変長更新）。**知見**: 長さ2,3,4で書込数が2,3,4と変化するため固定長雛形抽出段階で CORE_REJECT。 |

## 8. 代表合成コードと限界診断（詳細抜粋）

### `bt_rotateLeftRight` (`passthrough N=3`, GENERAL, 1476ms, rec=0)

```js
rotateLeftRight() {
    const hole0 = this.rotateLeftRight_h0();
    const hole1 = this.rotateLeftRight_h1(hole0);
    const hole2 = this.rotateLeftRight_h2(hole0, hole1);
    const hole3 = this.rotateLeftRight_h3(hole0, hole1, hole2);
    const hole4 = this.rotateLeftRight_h4(hole0, hole1, hole2, hole3);
    hole0.right = hole1;
    hole2.left = hole3;
    hole4.left = hole0;
    hole4.right = hole2;
    return hole4;
}
// rotateLeftRight_h0(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int]): Ref[Object<TNode>] =   leftOf(@thisRef, @nodeHeap, @nodeHeap)
// rotateLeftRight_h1(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int], @hole0: Ref[Object<TNode>]): Ref[Object<TNode>] =   leftOf(rightOf(@hole0, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)
// rotateLeftRight_h2(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int], @hole0: Ref[Object<TNode>], @hole1: Ref[Object<TNode>]): Ref[Object<TNode>] =   @thisRef
// rotateLeftRight_h3(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int], @hole0: Ref[Object<TNode>], @hole1: Ref[Object<TNode>], @hole2: Ref[Object<TNode>]): Ref[Object<TNode>] =   rightOf(rightOf(@hole0, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)
// rotateLeftRight_h4(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int], @hole0: Ref[Object<TNode>], @hole1: Ref[Object<TNode>], @hole2: Ref[Object<TNode>], @hole3: Ref[Object<TNode>]): Ref[Object<TNode>] =   rightOf(@hole0, @nodeHeap, @nodeHeap)
```

### `pt_rotateLeft` (`passthrough N=3`, GENERAL_PRECOND, 537ms, rec=0)

```js
rotateLeft() {
    const hole0 = this.rotateLeft_h0();
    const hole1 = this.rotateLeft_h1(hole0);
    const hole2 = this.rotateLeft_h2(hole0, hole1);
    hole0.right = hole1;
    hole1.parent = hole0;
    hole2.left = hole0;
    hole0.parent = hole2;
    hole2.parent = null;
    return hole2;
}
// rotateLeft_h0(@thisRef: Ref[Object<PTNode>], @nodeHeap: List[Object<PTNode>], @leftHeap: List[Object<PTNode>], @parentHeap: List[Object<PTNode>], @rightHeap: List[Object<PTNode>], @valHeap: List[Int]): Ref[Object<PTNode>] =   @thisRef
// rotateLeft_h1(@thisRef: Ref[Object<PTNode>], @nodeHeap: List[Object<PTNode>], @leftHeap: List[Object<PTNode>], @parentHeap: List[Object<PTNode>], @rightHeap: List[Object<PTNode>], @valHeap: List[Int], @hole0: Ref[Object<PTNode>]): Ref[Object<PTNode>] =   leftOf(rightOf(@thisRef, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)
// rotateLeft_h2(@thisRef: Ref[Object<PTNode>], @nodeHeap: List[Object<PTNode>], @leftHeap: List[Object<PTNode>], @parentHeap: List[Object<PTNode>], @rightHeap: List[Object<PTNode>], @valHeap: List[Int], @hole0: Ref[Object<PTNode>], @hole1: Ref[Object<PTNode>]): Ref[Object<PTNode>] =   parentOf(@hole1, @nodeHeap, @nodeHeap)
```
- 未見テスト失敗詳細: `edge[0]: Cannot read properties of null (reading 'parent')`

### `bt_detachLeftmost` (`passthrough N=3`, GENERAL, 218ms, rec=1)

```js
detachLeftmost() {
    const hole0 = this.detachLeftmost_h0();
    hole0.left = null;
}
// detachLeftmost_h0(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int]): Ref[Object<TNode>] =   if isNull(leftOf(leftOf(@thisRef, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)) then @thisRef else detachLeftmost_h0(leftOf(@thisRef, @nodeHeap, @nodeHeap), @nodeHeap, @leftHeap, @rightHeap, @valHeap)
```

### `bt_rotateLeftAtLeftmostParent` (`passthrough N=4`, GENERAL, 963ms, rec=1)

```js
rotateLeftAtLeftmostParent() {
    const hole0 = this.rotateLeftAtLeftmostParent_h0();
    const hole1 = this.rotateLeftAtLeftmostParent_h1(hole0);
    const hole2 = this.rotateLeftAtLeftmostParent_h2(hole0, hole1);
    const hole3 = this.rotateLeftAtLeftmostParent_h3(hole0, hole1, hole2);
    hole0.left = hole1;
    hole2.right = hole3;
    hole1.left = hole2;
}
// rotateLeftAtLeftmostParent_h0(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int]): Ref[Object<TNode>] =   if isNull(leftOf(leftOf(leftOf(@thisRef, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)) then @thisRef else rotateLeftAtLeftmostParent_h0(leftOf(@thisRef, @nodeHeap, @nodeHeap), @nodeHeap, @leftHeap, @rightHeap, @valHeap)
// rotateLeftAtLeftmostParent_h1(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int], @hole0: Ref[Object<TNode>]): Ref[Object<TNode>] =   rightOf(leftOf(@hole0, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)
// rotateLeftAtLeftmostParent_h2(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int], @hole0: Ref[Object<TNode>], @hole1: Ref[Object<TNode>]): Ref[Object<TNode>] =   leftOf(@hole0, @nodeHeap, @nodeHeap)
// rotateLeftAtLeftmostParent_h3(@thisRef: Ref[Object<TNode>], @nodeHeap: List[Object<TNode>], @leftHeap: List[Object<TNode>], @rightHeap: List[Object<TNode>], @valHeap: List[Int], @hole0: Ref[Object<TNode>], @hole1: Ref[Object<TNode>], @hole2: Ref[Object<TNode>]): Ref[Object<TNode>] =   leftOf(@hole1, @nodeHeap, @nodeHeap)
```

### `sll_swapValAt_ne` (`passthrough N=3`, GENERAL, 10174ms, rec=3)

```js
swapValAt(i, j) {
    const hole0 = this.swapValAt_h0(i, j);
    const hole1 = this.swapValAt_h1(i, j, hole0);
    const hole2 = this.swapValAt_h2(i, j, hole0, hole1);
    const hole3 = this.swapValAt_h3(i, j, hole0, hole1, hole2);
    hole0.val = hole1;
    hole2.val = hole3;
}
// swapValAt_h0(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @j: Int): Ref[Object<Node>] =   if isZero(@i) then @thisRef else nextOf(swapValAt_h0(@thisRef, @nodeHeap, @nextHeap, @valHeap, dec(@i), @j), @nodeHeap, @nodeHeap)
// swapValAt_h1(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @j: Int, @hole0: Ref[Object<Node>]): Int =   if isZero(@j) then loadInt(@valHeap, valOf(@thisRef, @nodeHeap, @valHeap)) else swapValAt_h1(nextOf(@thisRef, @nodeHeap, @nodeHeap), @nodeHeap, @nextHeap, @valHeap, @i, dec(@j), @hole0)
// swapValAt_h2(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @j: Int, @hole0: Ref[Object<Node>], @hole1: Int): Ref[Object<Node>] =   if isZero(@j) then @thisRef else nextOf(swapValAt_h2(@thisRef, @nodeHeap, @nextHeap, @valHeap, @i, dec(@j), @hole0, @hole1), @nodeHeap, @nodeHeap)
// swapValAt_h3(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @j: Int, @hole0: Ref[Object<Node>], @hole1: Int, @hole2: Ref[Object<Node>]): Int =   loadInt(@valHeap, valOf(@hole0, @nodeHeap, @valHeap))
```

### `dll_swapAdjacentAt` (`passthrough N=3`, GENERAL, 922ms, rec=1)

```js
swapAdjacentAt(i) {
    const hole0 = this.swapAdjacentAt_h0(i);
    const hole1 = this.swapAdjacentAt_h1(i, hole0);
    const hole2 = this.swapAdjacentAt_h2(i, hole0, hole1);
    const hole3 = this.swapAdjacentAt_h3(i, hole0, hole1, hole2);
    hole0.next = hole1;
    hole1.prev = hole0;
    hole2.next = hole3;
    hole3.prev = hole2;
    hole1.next = hole2;
    hole2.prev = hole1;
}
// swapAdjacentAt_h0(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<DLNode>], @valHeap: List[Int], @i: Int): Ref[Object<DLNode>] =   if isZero(dec(@i)) then @thisRef else nextOf(swapAdjacentAt_h0(@thisRef, @nodeHeap, @nextHeap, @prevHeap, @valHeap, dec(@i)), @nodeHeap, @nodeHeap)
// swapAdjacentAt_h1(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<DLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<DLNode>]): Ref[Object<DLNode>] =   nextOf(nextOf(@hole0, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)
// swapAdjacentAt_h2(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<DLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<DLNode>], @hole1: Ref[Object<DLNode>]): Ref[Object<DLNode>] =   nextOf(@hole0, @nodeHeap, @nodeHeap)
// swapAdjacentAt_h3(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<DLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<DLNode>], @hole1: Ref[Object<DLNode>], @hole2: Ref[Object<DLNode>]): Ref[Object<DLNode>] =   nextOf(@hole1, @nodeHeap, @nodeHeap)
```

### `dll_moveNodeToTail` (`passthrough N=3`, OVERFIT, 12867ms, rec=2)

```js
moveNodeToTail(i) {
    const hole0 = this.moveNodeToTail_h0(i);
    const hole1 = this.moveNodeToTail_h1(i, hole0);
    const hole2 = this.moveNodeToTail_h2(i, hole0, hole1);
    const hole3 = this.moveNodeToTail_h3(i, hole0, hole1, hole2);
    hole0.next = hole1;
    hole1.prev = hole0;
    hole2.next = hole3;
    hole3.prev = hole2;
    hole3.next = null;
}
// moveNodeToTail_h0(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<DLNode>], @valHeap: List[Int], @i: Int): Ref[Object<DLNode>] =   if isZero(dec(@i)) then @thisRef else nextOf(moveNodeToTail_h0(@thisRef, @nodeHeap, @nextHeap, @prevHeap, @valHeap, dec(@i)), @nodeHeap, @nodeHeap)
// moveNodeToTail_h1(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<DLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<DLNode>]): Ref[Object<DLNode>] =   nextOf(nextOf(@hole0, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)
// moveNodeToTail_h2(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<DLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<DLNode>], @hole1: Ref[Object<DLNode>]): Ref[Object<DLNode>] =   if equal(@thisRef, @hole0) then nextOf(nextOf(@hole1, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap) else if isZero(dec(dec(@i))) then nextOf(moveNodeToTail_h2(@hole0, @nodeHeap, @nextHeap, @prevHeap, @valHeap, @i, @hole0, @hole1), @nodeHeap, @nodeHeap) else nextOf(@hole1, @nodeHeap, @nodeHeap)
// moveNodeToTail_h3(@thisRef: Ref[Object<DLNode>], @nodeHeap: List[Object<DLNode>], @nextHeap: List[Object<DLNode>], @prevHeap: List[Object<DLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<DLNode>], @hole1: Ref[Object<DLNode>], @hole2: Ref[Object<DLNode>]): Ref[Object<DLNode>] =   nextOf(@hole0, @nodeHeap, @nodeHeap)
```
- 未見テスト失敗詳細: `core[0]: expected [11,33,44,55,66,77,88,22], got [11,33,44,55,22]; edge[0]: Cannot read properties of null (reading 'next')`

### `sll_insertAfterAt_targetFirst` (`passthrough N=3`, GENERAL, 566ms, rec=1)

```js
insertAfterAt(i, v) {
    const created0 = new Node();
    const hole0 = this.insertAfterAt_h0(i, v, created0);
    const hole1 = this.insertAfterAt_h1(i, v, created0, hole0);
    const hole2 = this.insertAfterAt_h2(i, v, created0, hole0, hole1);
    hole0.next = created0;
    created0.next = hole1;
    created0.val = hole2;
}
// insertAfterAt_h0(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @v: Int, @created0: Ref[Object<Node>]): Ref[Object<Node>] =   if isZero(@i) then @thisRef else insertAfterAt_h0(nextOf(@thisRef, @nodeHeap, @nodeHeap), @nodeHeap, @nextHeap, @valHeap, dec(@i), @v, @created0)
// insertAfterAt_h1(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @v: Int, @created0: Ref[Object<Node>], @hole0: Ref[Object<Node>]): Ref[Object<Node>] =   nextOf(@hole0, @nodeHeap, @nodeHeap)
// insertAfterAt_h2(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @v: Int, @created0: Ref[Object<Node>], @hole0: Ref[Object<Node>], @hole1: Ref[Object<Node>]): Int =   @v
```

### `sll_insertAfterAt_createdFirst` (`passthrough N=3`, GENERAL, 6858ms, rec=2)

```js
insertAfterAt(i, v) {
    const created0 = new Node();
    const hole0 = this.insertAfterAt_h0(i, v, created0);
    const hole1 = this.insertAfterAt_h1(i, v, created0, hole0);
    const hole2 = this.insertAfterAt_h2(i, v, created0, hole0, hole1);
    created0.val = hole0;
    created0.next = hole1;
    hole2.next = created0;
}
// insertAfterAt_h0(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @v: Int, @created0: Ref[Object<Node>]): Int =   @v
// insertAfterAt_h1(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @v: Int, @created0: Ref[Object<Node>], @hole0: Int): Ref[Object<Node>] =   if isZero(@i) then nextOf(@thisRef, @nodeHeap, @nodeHeap) else nextOf(insertAfterAt_h1(@thisRef, @nodeHeap, @nextHeap, @valHeap, dec(@i), @v, @created0, @hole0), @nodeHeap, @nodeHeap)
// insertAfterAt_h2(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @v: Int, @created0: Ref[Object<Node>], @hole0: Int, @hole1: Ref[Object<Node>]): Ref[Object<Node>] =   if isZero(@i) then @thisRef else insertAfterAt_h2(nextOf(@thisRef, @nodeHeap, @nodeHeap), @nodeHeap, @nextHeap, @valHeap, dec(@i), @v, @created0, @hole0, @hole1)
```

### `cdll_moveNodeToFront` (`passthrough N=3`, GENERAL_PRECOND, 819ms, rec=1)

```js
moveNodeToFront(i) {
    const hole0 = this.moveNodeToFront_h0(i);
    const hole1 = this.moveNodeToFront_h1(i, hole0);
    const hole2 = this.moveNodeToFront_h2(i, hole0, hole1);
    const hole3 = this.moveNodeToFront_h3(i, hole0, hole1, hole2);
    const hole4 = this.moveNodeToFront_h4(i, hole0, hole1, hole2, hole3);
    hole0.next = hole1;
    hole1.prev = hole0;
    hole2.next = hole3;
    hole3.prev = hole2;
    hole3.next = hole4;
    hole4.prev = hole3;
    return hole3;
}
// moveNodeToFront_h0(@thisRef: Ref[Object<CDLNode>], @nodeHeap: List[Object<CDLNode>], @nextHeap: List[Object<CDLNode>], @prevHeap: List[Object<CDLNode>], @valHeap: List[Int], @i: Int): Ref[Object<CDLNode>] =   if isZero(dec(dec(@i))) then nextOf(@thisRef, @nodeHeap, @nodeHeap) else nextOf(moveNodeToFront_h0(@thisRef, @nodeHeap, @nextHeap, @prevHeap, @valHeap, dec(@i)), @nodeHeap, @nodeHeap)
// moveNodeToFront_h1(@thisRef: Ref[Object<CDLNode>], @nodeHeap: List[Object<CDLNode>], @nextHeap: List[Object<CDLNode>], @prevHeap: List[Object<CDLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<CDLNode>]): Ref[Object<CDLNode>] =   nextOf(nextOf(@hole0, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)
// moveNodeToFront_h2(@thisRef: Ref[Object<CDLNode>], @nodeHeap: List[Object<CDLNode>], @nextHeap: List[Object<CDLNode>], @prevHeap: List[Object<CDLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<CDLNode>], @hole1: Ref[Object<CDLNode>]): Ref[Object<CDLNode>] =   prevOf(@thisRef, @nodeHeap, @nodeHeap)
// moveNodeToFront_h3(@thisRef: Ref[Object<CDLNode>], @nodeHeap: List[Object<CDLNode>], @nextHeap: List[Object<CDLNode>], @prevHeap: List[Object<CDLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<CDLNode>], @hole1: Ref[Object<CDLNode>], @hole2: Ref[Object<CDLNode>]): Ref[Object<CDLNode>] =   nextOf(@hole0, @nodeHeap, @nodeHeap)
// moveNodeToFront_h4(@thisRef: Ref[Object<CDLNode>], @nodeHeap: List[Object<CDLNode>], @nextHeap: List[Object<CDLNode>], @prevHeap: List[Object<CDLNode>], @valHeap: List[Int], @i: Int, @hole0: Ref[Object<CDLNode>], @hole1: Ref[Object<CDLNode>], @hole2: Ref[Object<CDLNode>], @hole3: Ref[Object<CDLNode>]): Ref[Object<CDLNode>] =   @thisRef
```
- 未見テスト失敗詳細: `edge[0]: refsyn: moveNodeToFront_h0 recursion does not shrink its arguments`

### `sll_spliceAfterAt_ge2` (`passthrough N=3`, OVERFIT, 10043ms, rec=2)

```js
spliceAfterAt(i, other) {
    const hole0 = this.spliceAfterAt_h0(i, other);
    const hole1 = this.spliceAfterAt_h1(i, other, hole0);
    const hole2 = this.spliceAfterAt_h2(i, other, hole0, hole1);
    const hole3 = this.spliceAfterAt_h3(i, other, hole0, hole1, hole2);
    hole0.next = hole1;
    hole2.next = hole3;
}
// spliceAfterAt_h0(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @other: Ref[Object<Node>]): Ref[Object<Node>] =   if isZero(@i) then @thisRef else nextOf(spliceAfterAt_h0(@thisRef, @nodeHeap, @nextHeap, @valHeap, dec(@i), @other), @nodeHeap, @nodeHeap)
// spliceAfterAt_h1(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @other: Ref[Object<Node>], @hole0: Ref[Object<Node>]): Ref[Object<Node>] =   @other
// spliceAfterAt_h2(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @other: Ref[Object<Node>], @hole0: Ref[Object<Node>], @hole1: Ref[Object<Node>]): Ref[Object<Node>] =   if isNull(nextOf(nextOf(@other, @nodeHeap, @nodeHeap), @nodeHeap, @nodeHeap)) then nextOf(@other, @nodeHeap, @nodeHeap) else spliceAfterAt_h2(nextOf(@thisRef, @nodeHeap, @nodeHeap), @nodeHeap, @nextHeap, @valHeap, @i, nextOf(@other, @nodeHeap, @nodeHeap), @hole0, @hole1)
// spliceAfterAt_h3(@thisRef: Ref[Object<Node>], @nodeHeap: List[Object<Node>], @nextHeap: List[Object<Node>], @valHeap: List[Int], @i: Int, @other: Ref[Object<Node>], @hole0: Ref[Object<Node>], @hole1: Ref[Object<Node>], @hole2: Ref[Object<Node>]): Ref[Object<Node>] =   nextOf(@hole0, @nodeHeap, @nodeHeap)
```
- 未見テスト失敗詳細: `core[1]: Cannot read properties of null (reading 'next')`
