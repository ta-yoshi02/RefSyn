# 2026-12-07 公平対照実験レポート（正式 `passthrough` 探索器 + 真の 2秒/15秒 予算）

## 1. 実験の目的と 2 つの改善点

1. **探索器・予算の統一**: 全状態変換 PBE・MOLD ともに正式化した既定 `passthrough` 版 `external/escher-ts` を共通使用し、予算 `a`（`maxCost=20`, 真の `timeoutMs=2000`, `searchSizeFactor=3`）および予算 `b`（`maxCost=32`, `timeoutMs=15000`, `searchSizeFactor=3`）で比較した。
2. **フェアな最小ヒープ部品集合の採用（案 A）**: 当初 `tasks_*.json` に含めていた汎用リスト部品 5 個（`head`, `tail`, `cons`, `nil`, `concat`）は、手書き参照式が一切使わないうえ、先頭起点実演上で `head(@nextHeap)`（コスト 2）が `nextOf(@thisRef)`（コスト 4）と観測的等価性により衝突・枝刈りされ、全状態変換 PBE を `0/10` へ不当に悪化させていた（`explosion_diagnostics.json` により判明）。そこで、参照式が実際に使う最小ヒープ更新部品集合（`insert`, `length`, `storeAtRef`, `freshRefFromHeap`, `nullRef`, `tripleHeap`＋自動生成フィールド読取り部品＋基本演算、および `with-nth` では `nthNextRef`）で全 8 構成（80 実行）を再計測した（`minimal_results.jsonl`, `minimal_heldout_results.json`）。

---

## 2. 最小ヒープ部品集合での全状態変換 PBE vs MOLD 比較結果

| 構成 | 予算 | 全状態変換 PBE 訓練OK | 全状態変換 PBE 一般化 (`default` & `roots-first`) | 備考 |
|---|---|---:|---:|---|
| `strict-no-nth:W` | a (2s) | 1 / 10 | **1 / 10** (`popFront`) | 再帰なし・`nthNextRef` なし |
| `strict-no-nth:W` | b (15s) | 1 / 10 | **1 / 10** (`popFront`) | 同上 |
| `strict-no-nth:WR` | a (2s) | 3 / 10 | **3 / 10** (`setAt`, `popFront`, `concat`) | 最大 4 尺度で計 8s/課題 |
| `strict-no-nth:WR` | b (15s) | 3 / 10 | **3 / 10** (`setAt`, `popFront`, `concat`) | 最大 4 尺度で計 60s/課題 |
| `with-nth:W` | a (2s) | 2 / 10 | **2 / 10** (`setAt`, `popFront`) | `nthNextRef` あり |
| `with-nth:W` | b (15s) | 2 / 10 | **2 / 10** (`setAt`, `popFront`) | 同上 |
| `with-nth:WR` | a (2s) | 3 / 10 | **3 / 10** (`setAt`, `popFront`, `concat`) | `WR` で `concat` も成功 |
| `with-nth:WR` | b (15s) | 3 / 10 | **3 / 10** (`setAt`, `popFront`, `concat`) | 同上 |
| **MOLD (`passthrough` 既定)** | **a (2s)** | **10 / 10** | **10 / 10** | 中央値 **1.38 秒**（0.20〜7.36 秒） |
| **MOLD (`passthrough` 既定)** | **b (15s)** | **10 / 10** | **10 / 10** | 中央値 **1.37 秒**（0.20〜30.31 秒） |

---

## 3. メソッド別詳細（最小ヒープ部品集合 全状態変換 PBE 8 構成 vs MOLD 既定予算 a）

| Method | 必要段数 (no-nth / with-nth) | Held-out | Whole-State (8構成最良) | 失敗時到達最大レベル / 積評価数 | MOLD 既定予算 `a` (`b=a`) | MOLD 拡張予算 `b` (`b=b`) |
|---|---:|---:|---|---:|---:|---:|
| `setAt` | 7 / 11 | 132 | **$\bigcirc$ (6/8 構成, 132/132)** | Lv 13 / 4.18M (`:W` 失敗時) | **132/132** (3.8秒) | 132/132 (3.4秒) |
| `append` | 24 / 24 | 24 | **$\times$ (0/8)** | Lv 14 / 4.96M | **24/24** (3.9秒) | 24/24 (3.9秒) |
| `prepend` | 24 / 24 | 24 | **$\times$ (0/8)** | Lv 14 / 4.68M | **24/24** (0.2秒) | 24/24 (0.2秒) |
| `insertAfterAt` | 41 / 59 | 108 | **$\times$ (0/8)** | Lv 13 / 5.11M | **108/108** (7.4秒) | 108/108 (9.7秒) |
| `popBack` | 13 / 13 | 21 | **$\times$ (0/8)** | Lv 16 / 2.39M | **21/21** (0.4秒) | 21/21 (0.5秒) |
| `popFront` | 13 / 13 | 21 | **$\bigcirc$ (8/8 構成, 21/21)** | — | **21/21** (0.2秒) | 21/21 (0.2秒) |
| `removeAt` | 22 / 30 | 87 | **$\times$ (0/8)** | Lv 13 / 3.09M | **87/87** (1.2秒) | 87/87 (1.2秒) |
| `concat` | 10 / 10 | 72 | **$\bigcirc$ (4/8 構成, 72/72)** | Lv 13 / 0.99M (`:W` 失敗時) | **72/72** (4.3秒) | 72/72 (30.3秒) |
| `swapAdjacentAt` | 76 / 80 | 69 | **$\times$ (0/8)** | Lv 13 / 2.99M | **69/69** (1.5秒) | 69/69 (1.6秒) |
| `splitAfterAt` | 13 / 19 | 108 | **$\times$ (0/8)** | Lv 13 / 2.86M | **108/108** (0.6秒) | 108/108 (0.6秒) |

---

## 4. アブレーション補足：汎用リスト部品（`head`/`tail`/`cons`/`nil`/`concat`）を含めた場合

- 汎用リスト部品 5 個を加えた設定（`results.jsonl` 全 80 実行）では、すべての実演がリスト先頭から始まるため、先頭要素取り出し `head(@nextHeap)`（コスト 2）とフィールド読取り `nextOf(@thisRef, @nodeHeap, @nextHeap)`（コスト 4）の出力ベクトルが全実演で一致し、観測的等価性により `nextOf(@thisRef)` が探索から除外された。
- その結果、最小部品集合で成功した `setAt`・`concat`・`popFront` まで失敗し、全状態変換 PBE は 8 構成すべてで事後状態合成 **0 / 10** となった。`setAt-env`（`strict-no-nth:WR`, 必要段数 7）を 180 秒（3 分）まで延長しても 593 万積評価（2.48 GB）・レベル 11 に達したまま未解決であった（`explosion_diagnostics.json`）。

---

## 5. 失敗原因の個別診断（`diagnose_failure_causes.mjs` / `failure_causes_diagnostics.json`）

1. **汎用リスト部品による衝突が時間切れになる理由（検証 A）**：
   `setAt`・`append`・`popBack`・`concat`・`removeAt`・`splitAfterAt` の 6 課題すべてで、`head(@nextHeap)`（コスト 2）と `nextOf(@thisRef, @nodeHeap, @nextHeap)`（コスト 4）の 3 実演上の値ベクトルが一致していた。`setAt-env` の再帰引数を `head(@nextHeap)` に置き換えると、基底の `ex0`（`arg0=0`）のみ通過し、`ex1`（`arg0=2`）・`ex2`（`arg0=3`）では 2 段目の再帰呼び出しで停止性尺度違反の `error` となり、過適合解にならず探索が時間切れまで空転することを確認した。
2. **`popBack` がレベル 15〜16 でも未発見となる真因（検証 B）**：
   `popBack-env` の基底例 `ex2`（長さ 2）では、削除後の `nextHeap` と `prevHeap` が偶然どちらも全要素 `null` で一致する。そのため、正解の基底式（コスト 13）より安いコスト 10 の過適合式 `tripleHeap(@valHeap, storeAtRef(@nextHeap, @thisRef, nullRef()), storeAtRef(@nextHeap, @thisRef, nullRef()))` が `ex2` に一致し、`AscendRecGoalSearch` がその枝を先取りして固定するため再帰評価に失敗し続ける。実際に `nextHeap'` と `prevHeap'` が異なる長さ 2 の基底例を 1 件追加すると、同一設定で **1.92 秒・レベル 13（コスト 27）** で一般解を合成した。
3. **`splitAfterAt` の時間境界（検証 C）**：
   同一の 3 実演・最小部品集合・`["next"]` 尺度単体で制限時間を 30 秒へ延ばすと、`splitAfterAt-env` は **レベル 13（約 170 万積評価）・24.1 秒（コスト 23）** で一般解を合成した（1 尺度 15 秒上限では時間切れ）。
