# 2026-12-07 DLL (`DLNode`) 全状態変換PBE対照実験レポート

## 1. 実験の目的と構成

- **目的**: 単方向リスト（SLL）で行った全状態変換PBE対照実験（`2026-11-30-whole-state-field-readers-strict` および `2026-11-29-whole-state-heldout`）を双方向リスト `DLNode { val, prev, next }` に拡張し、ポインタフィールドが 1 本から 2 本（全 3 フィールド）へ増えた場合に、全状態変換PBEと MOLD の差がどう変化するかを検証する。
- **対象 10 メソッド**（各 3 回の逐次呼び出し実演、SLL 9 メソッドの DLL 版 + `splitAfterAt`）:
  `setAt`, `append`, `prepend`, `insertAfterAt`, `popBack`, `popFront`, `removeAt`, `concat`, `swapAdjacentAt`, `splitAfterAt`（返り値を持つ `prepend`, `popFront`, `splitAfterAt` では `-env` と `-returnRef` の 2 課題、計 **13 サブ課題**）。
- **比較条件**（全 **120 実行**、`max_workers=4`）:
  - 全状態変換PBE 8 構成（10 メソッド × 2 部品集合 × 2 再帰設定 × 2 予算 = **80 実行**）:
    - 部品集合: `strict-no-nth`（`autoClassFieldComponents: true`, `exposeClassComponents: false`, `strictFieldAccess: true`, `tripleHeap`, `nullRef`, `storeAtRef`, `freshRefFromHeap` 等、手動走査部品なし）と `with-nth`（左記 + `nthNextRef`）
    - 再帰設定: `W`（`refsynMeta`・不変引数指定なし）と `WR`（`refsynMeta.pointerFields=["next","prev"]`・`recursiveInvariantArgNames=["nodeHeap","valHeap","nextHeap","prevHeap"]`、最大 4 尺度試行）
    - 予算: `a = {maxCost: 20, timeoutMs: 2000, searchSizeFactor: 3}`, `b = {maxCost: 32, timeoutMs: 15000, searchSizeFactor: 3}`
  - MOLD 4 構成（同一の 3 実演 `requests/<method>.json` × `{MOLD-std, MOLD-pt}` × `{a, b}` = **40 実行**）。
- **証人（witness）検証と未見テスト**:
  - `check_witnesses.mjs` により、全 26 本（`strict-no-nth` 13 本 + `with-nth` 13 本）の手書き一般解が型検査（`typed=true`）・訓練 3 例（`train=111`）・未見テスト全件（`head`/`interior`/`shared` の `default` および `roots-first` ヒープ順）で **100% 一致**することを確認済み（`witnesses.json`）。
  - 合成された全式および MOLD 生成コードは `heldout_eval.mjs` により未見テスト全件で評価した（`heldout_results.json`）。

---

## 2. 参照証人のコスト・必要レベル（SLL との比較の理論根拠）

全状態変換PBEが DLL で事後状態（`valHeap`, `nextHeap`, `prevHeap` の 3 配列組 `tripleHeap`）を再構成する際の最小参照式のコスト・必要 `AscendRec` レベルは次の通りである（`witnesses.json` 実測）。

| Sub-task | strict-no-nth rec | strict cost / lvl | with-nth rec | with-nth cost / lvl | Held-out cases |
|---|---:|---:|---:|---:|---:|
| `setAt-env` | rec | 22 / 12 | non-rec | 11 / 11 | 132 |
| `append-env` | rec | 40 / 24 | rec | 40 / 24 | 24 |
| `prepend-returnRef` | non-rec | 2 / 2 | non-rec | 2 / 2 | 24 |
| `prepend-env` | non-rec | 24 / 24 | non-rec | 24 / 24 | 24 |
| `insertAfterAt-env` | rec | 56 / 41 | non-rec | 59 / 59 | 108 |
| `popBack-env` | rec | 31 / 13 | rec | 31 / 13 | 21 |
| `popFront-returnRef` | non-rec | 4 / 4 | non-rec | 4 / 4 | 21 |
| `popFront-env` | non-rec | 13 / 13 | non-rec | 13 / 13 | 21 |
| `removeAt-env` | rec | 37 / 22 | non-rec | 30 / 30 | 87 |
| `concat-env` | rec | 26 / 10 | rec | 26 / 10 | 72 |
| `swapAdjacentAt-env` | rec | 91 / 76 | non-rec | 80 / 80 | 69 |
| `splitAfterAt-returnRef` | rec | 18 / 11 | non-rec | 6 / 6 | 108 |
| `splitAfterAt-env` | rec | 27 / 13 | non-rec | 19 / 19 | 108 |

- **DLL でのコスト増幅機構**: SLL の `pairHeap(val', next')`（2 ヒープ）では `prepend-env`（コスト 11）や `popFront-env`（1 更新）が `maxCost=20` 内に収まっていたのに対し、DLL では `nextHeap` と `prevHeap` の双方を 1 本の純粋式の中で同時に更新して `tripleHeap(vals, nexts, prevs)` に束ねる必要がある。その結果、`prepend-env` さえコスト 24 へ、`insertAfterAt-env` は必要レベル 41〜59 へ、`swapAdjacentAt-env` は必要レベル 76〜80 へと跳ね上がり、予算 `a`（`maxCost=20`）はもちろん予算 `b`（`maxCost=32`）の探索空間でも到達不能またはタイムアウトとなる。

---

## 3. 全体サマリー（DLL 全 120 実行 vs 既存 SLL 基準）

| System / Setting | Budget | Method Synth (Train OK) | Full Held-out (100% Pass) | Median Time (ms) | 備考 |
|---|---|---:|---:|---:|---|
| SLL Whole-State (`2026-11-30`, `with-nth`, W/WR) | a | 4 / 9 | - | - | `setAt`(2/10), `prepend`, `popFront`, `concat` |
| SLL Whole-State (`2026-11-30`, `with-nth`, W/WR) | b | 5 / 9 | **1 / 9** (`setAt`) | - | `2026-11-29`: `concat` 72/72->16/72 (`roots-first`), `prepend` 19/24, `popBack` 6/21, `popFront` 1/21 |
| SLL MOLD (`2026-11-30`) | a, b | **9 / 9** | **9 / 9** | - | 全9メソッド一般化 |
| **DLL `strict-no-nth:W`** | a | **0 / 10** | **0 / 10** | 2004.6 | `-env` 全滅（`prepend/popFront/splitAfterAt` の `-returnRef` のみ通過） |
| **DLL `strict-no-nth:W`** | b | **0 / 10** | **0 / 10** | 15003.8 | 同上 |
| **DLL `strict-no-nth:WR`** | a | **0 / 10** | **0 / 10** | 8002.7 | 4 尺度 × 2s すべて `-env` 失敗 |
| **DLL `strict-no-nth:WR`** | b | **0 / 10** | **0 / 10** | 60021.5 | 4 尺度 × 15s すべて `-env` 失敗 |
| **DLL `with-nth:W`** | a | **0 / 10** | **0 / 10** | 2004.6 | `nthNextRef` を与えても `-env` 全滅 |
| **DLL `with-nth:W`** | b | **0 / 10** | **0 / 10** | 15005.4 | `setAt-env`（証人コスト 11）を含め `-env` 全滅 |
| **DLL `with-nth:WR`** | a | **0 / 10** | **0 / 10** | 8002.5 | `-env` 全滅 |
| **DLL `with-nth:WR`** | b | **0 / 10** | **0 / 10** | 60003.3 | `-env` 全滅 |
| **DLL `MOLD-std`** | a | **10 / 10** | 4 / 10 | 308.4 | 4 不変ヒープ引数により `i` 走査 5 件と `append` が非再帰過適合 |
| **DLL `MOLD-std`** | b | **10 / 10** | 4 / 10 | 299.3 | 同上（`popBack` は 21/21 一般化） |
| **DLL `MOLD-pt`** | a | **10 / 10** | **10 / 10** | 1435.6 | 全 10 メソッドが未見テスト 100% 一致（`append`: len 1..3, `popBack`: len 4..2） |
| **DLL `MOLD-pt`** | b | **10 / 10** | **10 / 10** | 1304.9 | 同上 |

---

## 4. メソッド別詳細（予算 `b` 比較）

| Method | Total Held-out | Whole-State (8構成すべて) | MOLD-std Held-out (Time) | MOLD-pt Held-out (Time) | 監査・失敗原因メモ |
|---|---:|---|---|---|---|
| `setAt` | 132 | NG (0/10 `-env` 失敗) | 57/132 (571ms) | **132/132** (3181ms) | `pt` は 1 再帰穴で 100% 一般化 |
| `append` | 24 | NG (`-env` 失敗) | 9/24 (246ms) | **24/24** (2991ms) | `pt` は `isNull(nextOf(@thisRef))` 1 再帰穴で 100% 一般化（`std` は非再帰過適合） |
| `prepend` | 24 | NG (`-returnRef` のみ OK, `-env` 失敗) | **24/24** (184ms) | **24/24** (192ms) | 非再帰で双方 100% 一般化 |
| `insertAfterAt` | 108 | NG (`-env` 失敗) | 54/108 (299ms) | **108/108** (8779ms) | 5 書込でも `pt` は 1 再帰穴で 100% 一般化 |
| `popBack` | 21 | NG (`-env` 失敗) | **21/21** (266ms) | **21/21** (450ms) | `isNull(nextOf(nextOf(@thisRef)))` 1 再帰穴で双方 100% 一般化 |
| `popFront` | 21 | NG (`-returnRef=head(@nextHeap)` のみ OK, `-env` 失敗) | **21/21** (190ms) | **21/21** (234ms) | 非再帰で双方 100% 一般化 |
| `removeAt` | 87 | NG (`-env` 失敗) | 48/87 (325ms) | **87/87** (953ms) | `pt` は 1 再帰穴 (`isZero(dec(@i))`) で 100% 一般化 |
| `concat` | 72 | NG (`-env` 失敗) | **72/72** (4968ms) | **72/72** (30234ms) | `this` 末尾走査 1 本で双方 100% 一般化 |
| `swapAdjacentAt` | 69 | NG (`-env` 失敗) | 39/69 (339ms) | **69/69** (1305ms) | 6 書込でも `pt` は 1 再帰穴で 100% 一般化 |
| `splitAfterAt` | 108 | NG (`-returnRef` のみ OK, `-env` 失敗) | 54/108 (286ms) | **108/108** (540ms) | `pt` は 1 再帰穴 + `nextOf(hole0)` で 100% 一般化 |

- **全状態変換PBEにおける部分成功の内訳**: 80 実行中、成功したサブ課題は返り値参照だけを求める `prepend-returnRef`（`freshRefFromHeap(@nodeHeap)`）、`popFront-returnRef`（`head(@nextHeap)` というリスト位置依存の過適合式）、および `splitAfterAt-returnRef`（`strict-no-nth` では `isZero` 3段分岐の過適合式、`with-nth` では `nthNextRef(@thisRef, @nodeHeap, @nextHeap, inc(@arg0))`）の 3 種のみであり、**事後状態 `*-env` を合成できた実行は 80 回中 0 回**であった。

---

## 5. SLL vs DLL 対照実験から得られる結論

1. **全状態変換PBEはクラス複雑度に対して急激にスケール破綻する**: SLL では 9 メソッド中 5 メソッド（ただし未見一般化は実質 `setAt` 1/9 のみ）で式を返せた全状態変換PBEが、ポインタが 1 本増えただけの `DLNode` では `strict-no-nth` / `with-nth`・`W` / `WR`・予算 `a` / `b` の **全 8 構成で 0/10（完全全滅）** となった。理由は (a) 入力変数（`nodeHeap, valHeap, nextHeap, prevHeap`）と自動生成フィールド読取り部品（`valOf/nextOf/prevOf/has*`）の増加による組合せ爆発、および (b) `nextHeap` と `prevHeap` の同時更新を `tripleHeap` 内の深い `storeAtRef` 入れ子で構築する必要があるためである。
2. **MOLD は操作グラフによる構造分離により DLL でも不変に機能する**: MOLD では、`swapAdjacentAt`（6 更新、証人レベル 76〜80）や `insertAfterAt`（5 更新、証人レベル 41〜59）のような複数ポインタ張替えであっても、実演中の書込対象と右辺の骨格が操作グラフとして先に固定されるため、各穴のPBE問題は単一の参照 `Ref[Object<DLNode>]`（または `Int`）を求める再帰 0〜1 本の軽量な探索へ帰着し、適切な実演（`append` の `len=1..3`、`popBack` の `len=4..2` を含む）に対して **10/10 すべてで未見テスト 100% 一般化**を達成した。
