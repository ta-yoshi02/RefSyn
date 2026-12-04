# 実演追加と再帰探索の診断（2026-11-13）

`penultimateRef` を除いた状態を維持して実演を追加した。
正式な実装への変更は親ディレクトリに記録した `src/escher_bridge.rs` の1行だけで、commit はしていない。
このディレクトリの減少判定変更は実験用スクリプト内だけで行い、adapter、escher-ts、全体検証器は変更していない。

## 実演の追加

Kanon 画面で長さ4、3、2の3呼出しについて末尾への `next` 辺を切る実演を新たに記録し、accept して Synthesize を押した。
画面用プログラムのロード処理と script タグの展開は親ディレクトリの実験と同じである。
HTTP 経路で合成し、長さ2に対応する分岐が追加された helper がエディタへ反映された。
要求は `ui-three-request.json`、反映されたソースは `ui-three-source.js`、画面は `ui-three-result.png` に保存した。
保存要求を同じ実装へ再送した `ui-three-response.json` は全体検証3/3を通過し、画面に反映されたソースと helper およびメソッドの文字列が一致した。
画面で返った応答 JSON そのものは取得していない。

続いて、最初の2件の画面実演を保存した要求に、長さ2、5、6、7、8、10、12、16の編集例を順に追加し、計3〜10件の8条件を実行した。
これらの追加例は参照仕様（末尾の直前の `next` を `null` にする）から生成した編集仕様であり、Kanon の手動実演ではない。
`run.py` の追加例では値を100、101、102、…と連続させたため、5件目以降は「末尾の値から1を引いた値を持つノードを探す」という式が選ばれた。
実演数だけを増やしても値の相関に依存した式を排除できないことが分かったため、`run_varied.py` では追加例の値を `[37,-11,4,103,-50,0,4,19,73,-6,200,9,-91,14,3,8]` の各長さの接頭辞に変えた。
この値配列も多様な入力全体を代表するものではない。
二つの条件は別々の保存先として扱う。

全条件で探索予算は `maxCost=20`、`timeoutMs=2000`、`searchSizeFactor=3` とした。
`compare.mjs` は長さ2〜24と4種類の値配列（昇順、同値、負値、交互値）の92入力で全既存ノードのフィールドと返り値を比較する。
この入力集合は診断中に構成した比較集合であり、独立した事前登録ホールドアウトではない。

| 条件 | 合成と全体検証 | 92入力との一致 |
| --- | --- | --- |
| 元の2実演（長さ4、3） | 2/2 | 8/92 |
| 新しい画面実演3件（長さ4、3、2） | 3/3 | 12/92 |
| 生成追加例、連続値、計4件 | 4/4 | 16/92 |
| 生成追加例、連続値、計5〜10件 | 各実演を再現 | 各30/92 |
| 生成追加例、変更した値、計4件 | 4/4 | 12/92 |
| 生成追加例、変更した値、計5〜10件 | 各条件で合成失敗 | 合成メソッドなし |

3件の場合の穴の式は概略として次のとおりであり、再帰ではない。

```js
nthNext(this, 2) === null ? this
  : nthNext(this, 3) === null ? this.next
  : nthNext(this, 2)
```

変更した値の5件条件について escher-ts の診断を直接取得すると、通常の減少判定では約158msで `exhausted`（20レベル）だった。
この失敗をタイムアウトと断定することはできない。
通常の adapter の失敗メッセージは両者を区別しない。

## 再帰の減少判定

通常の adapter は `argListCompare: anyArgSmaller` を使い、escher-ts の既定値 `enforceDecreasingMeasure: true` を維持する。
`anyArgSmaller` は増加する引数がなく、少なくとも一つの引数が厳密に小さいことを要求する。
参照値の大小は参照番号の絶対値で比較される。

今回の task は受信オブジェクトが `Ref(0)`、その `next` が `Ref(1)` なので、heap を変えずに `this.next` へ進む再帰呼出しはこの判定を満たさない。
`recursion-audit.mjs` で次の候補を手動構成して評価すると、通常の減少判定では5例中1例、判定を無効にした場合は5例すべてに一致した。
1例だけ通るのは再帰を必要としない長さ2の例である。
手動構成した候補と実際に探索で得た候補は別の証拠として記録している。

```js
popBack_h0() {
  return this.next.next === null ? this : this.next.popBack_h0();
}
```

減少判定を単に無効化する診断では、2秒で探索失敗し、予算を `maxCost=32`、15秒に広げてもタイムアウトした。
通常の走査部品を除いた条件と `isNull`、`nextOf` だけの条件についての結果を `extended-search-audit.json` に保存した。
判定の無効化だけで探索が成功するとはいえない。

そこで `heap-measure-search.mjs` では、heap 引数を変えず、`next` に沿って null まで進む残りの長さが減少する呼出しだけを許した。
循環や範囲外参照などで長さを求められない場合は拒否する。
これはリスト構造を使った実験用の減少判定であり、任意の構造に適用できる修正案としては扱わない。
`nextHeap` を使うこと自体がドメイン知識である点も含め、部品集合の変更とは区別する。

変更した値の5実演を使い、元と同じ2秒、cost 20、factor 3で次の結果を得た。
heap の不変引数も `job.recursiveInvariantArgIndices` に従って固定し、減少判定自体でも受信オブジェクト以外の引数が同一であることを確認した。

| 部品集合 | 探索時間 | 得られた式 | 92入力との一致 |
| --- | --- | --- | --- |
| `isNull` と `nextOf` のみ | 約20ms | 上の再帰式 | 92/92 |
| 通常集合から走査3部品を除外 | 約7ms | 上の再帰式 | 92/92 |
| `penultimateRef` だけを除いた通常集合 | 約11ms | 基底条件を `nthNextRef(this, 2)` で調べる再帰式 | 92/92 |

したがって、基本的なフィールド読取りと再帰から `penultimateRef` に相当する式を合成できることは、この5実演で実際に確認できた。
92入力との一致は有限の比較であり、任意入力での正しさの証明ではない。

## 全体検証器による再帰 helper の拒否

構造に基づく減少判定で合成した3候補は、既存の独立した参照仕様との12ケース比較でも全件一致した。
しかし、正式な `validateWholeMethod` は3候補すべてを実演1で拒否した。
結果は `heap-measure-validation-summary.json` に保存した。
したがって、この再帰候補について「全体検証通過」「Kanon に反映済み」とは主張しない。

拒否の原因は `runtime/whole-method-validation.mjs` の helper の結果収集と `results.length !== 1` のチェックである。
同じ prototype 上の helper をラップしているため、再帰の内部呼出しも結果として収集される。
`helper-call-audit.mjs` で実測すると、長さ4では3回の戻り値すべてが期待する末尾直前の同じノードであり、最外呼出しの結果も期待値と一致した。
それでも結果数が3なので拒否される。
5実演の最外呼出しの結果は全件一致した。
検証器のソースやチェックを変更して通した結果ではない。

## 保存物と再実行

- `ui-three-*`：新しい3件の画面実演と反映結果。
- `examples-3`〜`examples-10`：連続値の生成例を追加した要求、応答、task、実行ログ、有限比較。
- `varied-values/examples-*`：変更した値の生成例を追加した同種の保存物。
- `summary.json`、`varied-values/summary.json`、`comparison-summary.json`：条件別の集計。
- `recursion-audit.json`：手動候補の実行と通常の減少判定。
- `search-audit.json`、`extended-search-audit.json`：判定を無効化した探索診断。
- `heap-measure-search.json`：構造に基づく減少判定で実際に合成した式と時間。
- `heap-measure-*-response.json`：合成した候補と正式な全体検証器による拒否結果。
- `heap-measure-*-comparison.json`、`heap-measure-*-reference-comparison.json`：92入力および既存12ケースとの比較。
- `helper-call-audit.json`：再帰 helper の戻り値と呼出し回数。

リポジトリルートから次を実行する。
既存の `run_payload` 実行ファイルは `penultimateRef` 除外後の Rust ソースからビルドしておく。

```sh
cargo build --example run_payload
python3 docs/evaluation_cases/reruns/2026-11-13-no-penultimate/progression/run.py
python3 docs/evaluation_cases/reruns/2026-11-13-no-penultimate/progression/run_varied.py
node docs/evaluation_cases/reruns/2026-11-13-no-penultimate/progression/recursion-audit.mjs
node docs/evaluation_cases/reruns/2026-11-13-no-penultimate/progression/extended-search.mjs
node docs/evaluation_cases/reruns/2026-11-13-no-penultimate/progression/heap-measure-search.mjs
node docs/evaluation_cases/reruns/2026-11-13-no-penultimate/progression/validate-search.mjs
node docs/evaluation_cases/reruns/2026-11-13-no-penultimate/progression/compare.mjs
node docs/evaluation_cases/reruns/2026-11-13-no-penultimate/progression/helper-call-audit.mjs
```

`tasks.json` は実行時に応答の `list_environment_info` に記されたパスから保存したものである。
再生成した要求の task を使う場合は、対応するファイルを同じ手順で差し替える。
今回の Rust ソース変更は前の実験と同じ1行であり、既知の回帰テスト失敗は親ディレクトリの記録のとおりである。
この追加実験では Rust のテスト一式を再実行していない。
