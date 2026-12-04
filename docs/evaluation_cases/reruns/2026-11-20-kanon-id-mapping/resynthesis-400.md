# 別の不具合：コード反映後の再合成が HTTP 400 になる（2026-11-20、未修正）

ID の誤対応の修正（`fix/`）とは別の問題として記録する。

## 現象

1. Kanon で insertBeforeLast を記録し、合成する。全体検証を通り、コードが反映される。
2. そのまま Synthesize をもう一度押すと、HTTP 400 になる。

RefSyn の理由は次のとおり。

```
Kanon could not record the pre-call state: Existing method changed the heap before demonstration edits; this validation input is unsupported
```

再現の記録：

- `fix/browser/fixed-ibl-positive-synth2-*`：実演3件、Kanon の修正 v1
- `fix/browser-v2/v2-ibl-one-synth2-*`：実演1件、v2

どちらでも、要求の ID（対応表・操作列の端点）は正しかった。

## 原因の場所

- Kanon は、検証用の状態を呼出し前のヒープとして記録する。実演の編集は、既存のメソッドが残したヒープに対するものとして扱う。
- `confirmValidationPreState`（`testize.js:1050-1058`）は、既存のメソッドがヒープを変えた場合に、検証用の状態を誤りとして送らない。
  - コメント（`:1049`）："The demonstration edits the heap left by the existing method, while validation replays them on the pre-call heap."
- RefSyn は検証用の状態がない要求を合成しない（`src/demonstration.rs:113-114`）。

## 影響

- ヒープを変えるメソッドでは、コードを反映した後に同じ実演で合成し直すことができない。
- 実演を追加して結果を改善する使い方を主張するなら、この問題は重要である。

確かめていないこと：

- 実演を追加してから再合成する場合（反映したコードが既存の実演を満たし、新しい実演だけが編集を持つ場合）にどうなるか。
- ヒープを変えないメソッド（bstGet など）での再合成。

## 状態

未修正である。今回の ID の修正には含めない。妥当な制限かどうかも判断していない。既存の制限であることは、妥当であることを意味しない。

2026-11-20 の判断：

- コード反映後にもう一度 Synthesize を押したのは、ID 対応付けの修正を確かめるためだった。
- 再合成や、合成後に実演を足して改善する利用手順は、今回の要件として決めていない。
- そのため、この問題は記録に残すだけにする。追加の調査・修正・ボタンの無効化は行わない。
- 原因の調査（修正前）は `../2026-11-20-kanon-resynthesis/` にある。
