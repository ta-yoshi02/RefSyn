# 2026-12-09 既定予算 4 秒・再帰評価の深さ上限 256 での再計測

## 変更点
- 既定の探索予算を「コスト上限 20，1 穴 1 尺度あたり 4 秒，サイズ係数 3」とした（従来 2 秒。2 秒には根拠がなかった）。
- escher-ts の `recursiveImpl` に，候補 1 個の評価中に許す入れ子の再帰呼出し数の上限（既定 256）を入れた。上限に達した評価は例外で巻き戻して `valueError` とし，その結果はメモ化しない。

## 上限と予算の根拠
- `recursion_depth_2s.json`：上限を入れる前（2 秒）に計測した，値を返した評価の最大の入れ子深さは，Rust 全テスト 79 実行で 29，MOLD 18 件で 5，全状態変換 PBE で 3。上限 256 はこの約 9 倍。
- 数百段の評価はすべて誤った候補（挿入値 `v` を 1 ずつ減らす再帰など，整数尺度を満たすが意味のない再帰）によるもので，CDLL `insertAfterAt` で 911 段に達し，ブラウザの Worker のスタックを溢れさせていた。
- 上限 256 のもとで，各穴の合否を決めた尺度の所要時間は最大 1.53 秒（CDLL `insertBeforeAt_h1`，上限なしでは 2.76 秒）。4 秒はその約 2.6 倍の余裕をもつ。

## 結果（4 秒，上限 256）
| 対象 | 結果 | ファイル |
|---|---|---|
| Kanon MOLD 18 メソッド（WASM パイプライン） | 3 回とも 18/18（実演外検査を含む）。`node --stack-size=400` でも 2 回とも 18/18 | `kanon_18_wasm_results_4s_r{1,2,3}.json` |
| RQ2 MOLD 側（DLNode 10 メソッド） | 10/10 検証合格。合成コードは 2 秒時と同一 | `mold_dll10_4s.json` |
| RQ2 全状態変換 PBE（最小部品集合，4 構成 × 10） | 成功メソッドは 2 秒・15 秒と同一（strict-no-nth W: `popFront`，strict-no-nth WR: `setAt`/`popFront`/`concat`，with-nth W: `setAt`/`popFront`，with-nth WR: `setAt`/`popFront`/`concat`）。成功した式も 2 秒時と同一 | `minimal_results_4s.jsonl` |
| RefSyn テスト | `cargo test`（既定 4 秒），`node --test runtime/*.test.mjs` 80/80，web 28/28 すべて成功 | — |

合成時間は最大 24 秒（`ParentTreeNode.insertLeftmost`）。各穴の各尺度を逐次に探索し，解のない尺度が制限時間まで探索を続けることが大半を占める。

## 再現
```
node docs/evaluation_cases/reruns/2026-12-07-dll-fair-passthrough/verify_kanon_18_wasm.mjs --timeoutMs 4000
node docs/evaluation_cases/reruns/2026-12-07-dll-fair-passthrough/run_minimal_baseline.mjs <strict-no-nth|with-nth> <W|WR> c <method>
ESCHER_TS_MAX_COST=20 ESCHER_TS_TIMEOUT_MS=4000 ESCHER_TS_SEARCH_SIZE_FACTOR=3 \
  target/debug/examples/run_payload docs/evaluation_cases/reruns/2026-12-07-dll-whole-state-baseline/requests/<method>.json
```
`verify_kanon_18_wasm.mjs` は同じディレクトリの `kanon_18_wasm_results.json` を上書きする。
