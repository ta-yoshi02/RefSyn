# 論文の5メソッドを、追加した走査部品なしで合成した結果（2026-11-18、未コミット）

## 何をしたか

論文の5メソッド（setAt、insert、append、prepend、popBack）について、RefSyn のために escher-ts に追加した走査部品を外して合成した。
外したのは `last_ptr`、`penultimateRef`、`nthNextRef`、`findByValueRef` の4つで、いずれも ksdkt のコミットで `common-comps-heap.ts` に追加されたものである。
残る部品は `isNull`、`equal`、`and`、`or`、`not`、`isZero`、`isNonNeg`、`zero`、`inc`、`dec` と、クラスのフィールドから自動で作られる `nextOf`、`hasNext` などである。

ソースは変更していない。Rust が呼ぶ JS の実行スクリプトを、環境変数 `ESCHER_JS_RUNNER` で `runner.mjs` に差し替え、部品とアダプターを切り替えた。

| 条件 | 部品 | アダプター |
| --- | --- | --- |
| `full/old` | 論文時点（4部品あり） | HEAD（再帰は参照 ID の順で判定） |
| `full/new` | 論文時点 | 作業中のもの（C1。`../INTEGRATION.md`） |
| `base/old` | 4部品なし | HEAD |
| `base/new` | 4部品なし | 作業中のもの |

作業ツリーの `src/escher_bridge.rs` は `penultimateRef` を外す変更を含む（別の作業によるもので、未コミット）。`full` では `runner.mjs` が `penultimateRef` を `last_ptr` の後ろに戻し、論文時点の部品の並びにしている。部品の並びは各実行の `components.jsonl` に記録した。

評価は二つある。

1. **画面記録（`run.py`）。** `tests/recordings/<method>/request.json` を `run_payload` で最後まで実行し、全体検証の結果を見た。通ったものは `scripts/compare_with_reference.mjs` で `reference.mjs` の15入力（popBack は12入力）と比べた。全フィールド、返り値、参照の同一性を比べる。
2. **大規模な差分比較。** `cargo test --test whole_method_validation_tests matches_the_reference_on_unseen_inputs` を同じ環境変数で実行した。この5本は保存済みの評価ケース（`Obj` と `f`、`g` のクラス）から合成し直し、最大5,160呼出しを参照と比べる。最初の不一致で止まるので、結果は合否と最初の不一致だけである。

実演の数とリストの長さは次のとおり（画面記録。受け手からたどれるノード数で、2件目以降が前の呼出しの後の状態から始まる記録もある）。

| メソッド | 実演 | ノード数 | 引数 |
| --- | --- | --- | --- |
| setAt | 3 | 4, 4, 4 | (0, 46), (2, 60), (3, 18) |
| insert | 3 | 3, 4, 5 | (0, 89), (2, 46), (1, 71) |
| append | 3 | 2, 3, 4 | 53, 89, 46 |
| prepend | 2 | 2, 3 | 53, 89 |
| popBack | 2 | 4, 3 | なし |

## 結果

### 画面記録：参照の15入力との一致

全20実行で全体検証は passed だった（実演には全部一致する）。

| メソッド | `full/old` | `full/new` | `base/old` | `base/new` |
| --- | --- | --- | --- | --- |
| setAt | 15/15 | 15/15 | **13/15** | **13/15** |
| insert | 15/15 | 15/15 | **13/15** | **13/15** |
| append | 15/15 | 15/15 | **6/15** | **12/15** |
| prepend | 15/15 | 15/15 | 15/15 | 15/15 |
| popBack | 12/12 | 12/12 | **3/12** | **3/12** |

### 大規模な差分比較

| メソッド | `full/old` | `full/new` | `base/old` | `base/new` |
| --- | --- | --- | --- | --- |
| setAt | ok | ok | FAILED | FAILED |
| insert | ok | ok | FAILED | FAILED |
| append | ok | ok | FAILED | FAILED |
| prepend | ok | ok | ok | ok |
| popBack | ok | ok | FAILED | FAILED |

最初の不一致は、insert が長さ5・`i = 3` の入力で、ほかの3つは `null` のフィールドを読む TypeError だった。

### 選ばれた穴の式（画面記録）

| 穴 | `full`（old と new で同じ） | `base/old` | `base/new` |
| --- | --- | --- | --- |
| setAt の対象ノード | `nthNextRef(this, a)` | `a` が 0、2、それ以外で場合分けし、`nextOf` を0、2、3回たどる分岐式 | 同左 |
| insert の2つの穴 | `nthNextRef(this, i+1)`、`nthNextRef(this, i)` | `i` が 0、1、それ以外で場合分けする分岐式 | 同左 |
| append の末尾 | `last_ptr(this)` | 長さ2〜4の実演を場合分けする分岐式 | **再帰式** `if isNull(next(next(this))) then next(this) else append_h1(next(this), …)` |
| popBack の末尾直前 | `penultimateRef(this)` | `if hasNext(next(next(this))) then next(next(this)) else next(this)`（長さ4と3にだけ合う） | 同左 |
| prepend | 引数と `this` だけで書ける | 同左 | 同左 |

不一致の内訳：

- setAt：実演にない添字で誤る（実演は `a` = 0、2、3。誤ったのは `a = 1` と `a = 4`）。
- insert：実演より大きい添字で誤る（実演は `i` = 0、1、2。誤ったのは `i = 3` と `i = 4`）。
- append：`base/old` は長さ1、5、8で誤る。`base/new` の再帰式は長さ5、8では正しく、長さ1だけで誤る（`this.next` が `null` なので `next(next(this))` が読めない）。実演の最短の長さは2である。
- popBack：長さ4と3の実演にしか合わない式（`this.next.next.next !== null ? this.next.next : this.next`）で、長さ2、5、8で誤る。

## 読み取れること

- **走査部品なしでは、5メソッドのうち prepend しか正しく合成されない。** 残りの4つは、実演には一致するが、実演の大きさを越えると誤る分岐式（append の新しい判定では再帰式）になる。全体検証はすべて通るので、この誤りは採用前には検出されない。
- **C1 で変わったのは append だけである。** 末尾を探す再帰式が見つかり、15入力中12入力が正しくなった。setAt と insert では添字で進む再帰（`if isZero(a) then this else rec(next(this), dec(a))`）が、popBack では末尾直前の再帰が見つからず、ID 順の判定と同じ分岐式になった。
- 原因は、判定よりも実演の少なさだと考えられる。AscendRec は、最初に成功したレベルの式を返す。2〜3件の実演では、場合分けの式が再帰式より低いレベルで実演に一致してしまう。11-13 の実験では、popBack に長さ2の実演を足して3件にすると、再帰式（コスト18）が得られた（`../README.md`）。今回は実演を足していない。
- **論文の結果（5メソッドとも参照と一致）は、追加した4部品に依存している。** 部品を外すと、画面で記録した実演の数（2〜3件）では再現しない。

## 確かめていないこと

- 実演を足した場合（`counterexamples/README.md` で開発用に確かめた）。
- 大規模な差分比較の一致件数（テストが最初の不一致で止まるため）。
- 時間の予算を変えた場合。全実行で既定の予算を使い、時間は各メソッド1.6秒以下だった（`results.json` の `seconds`）。

## 再実行

```sh
cargo build --example run_payload
python3 docs/evaluation_cases/reruns/2026-11-18-recursion-check/paper-five/run.py
```

大規模な差分比較は、条件ごとに次を実行した（`<lib>` は `full` か `base`、`<adapter>` は `old` か `new`）。

```sh
ESCHER_JS_RUNNER=$PWD/docs/evaluation_cases/reruns/2026-11-18-recursion-check/paper-five/runner.mjs REFSYN_LIB=<lib> REFSYN_ADAPTER=<adapter> \
  cargo test --test whole_method_validation_tests matches_the_reference_on_unseen_inputs -- --nocapture --test-threads=1
```

ログは `runs/<lib>-<adapter>/` にある。`old-adapter.mjs` は HEAD のアダプターの import を絶対パスに書き換えた複製である。

合成した全メソッドの一覧は `programs.md`（`node render.mjs` で再生成）。
