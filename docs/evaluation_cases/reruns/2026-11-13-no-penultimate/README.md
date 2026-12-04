# penultimateRef を除いた popBack の合成（2026-11-13）

`src/escher_bridge.rs` の `library_components` から `penultimateRef` だけを外して、`popBack` を合成した。
ソース変更は未コミットである。
`last_ptr`、`nthNextRef`、`findByValueRef` は残し、探索条件は `maxCost=20`、`timeoutMs=2000`、`searchSizeFactor=3` のままにした。
リビジョンは `conditions.json` に記録した。

## 保存済み実演との比較

除外前と除外後の両方で `saved-request.json`（既存の長さ4と3の2実演）を `cargo run --example run_payload` に渡した。
両条件の task JSON は、`components` から `penultimateRef` を除けば同一だった。
両条件とも PBE、JavaScript 翻訳、組み立てたメソッドの実演再生（2/2）を通過した。

| 条件 | 合成された穴の式（要旨） | 長さ2〜10の36入力との一致 |
| --- | --- | --- |
| 除外前 | `penultimateRef(this, nextHeap)` | 36/36 |
| 除外後 | `nthNext(this, 3) == null ? this.next : nthNext(this, 2)` | 8/36 |

36入力は長さ2〜10と、昇順、同値、負値、交互値の4種類の値配列の積である。
`compare.mjs` は全既存ノードの値と参照先、および返り値を、末尾の一つ前の `next` だけを `null` にする参照仕様と比較する。
空リストと長さ1は操作の仕様を別に定める必要があるため含めていない。
これは有限の比較であり、除外前の任意入力での正しさを証明するものではない。
入力集合は生成式を確認した後に構成した診断用の比較集合であり、事前固定した独立ホールドアウトではない。

除外後に一致したのは実演と同じ長さ3と4だけだった。
例えば長さ5では、3番目のノードの `next` を切るため、末尾の2ノードを切り離してしまう。
今回の2実演だけでは、末尾の一つ前を一般的に求める式は得られていない。
`penultimateRef` を使わずにその式を合成できない、という不可能性を示す結果ではない。

## Kanon 画面での新しい実演

保存済み記録の再送とは別に、ローカル Kanon の画面で次のプログラムの2呼出しを実演した。
プログラムは一時ページのロード処理でエディタへ設定し、以下の辺の削除、accept、Synthesize は画面操作で行った。

```js
class Node {
  constructor(v) { this.next = null; this.val = v; }
  popBack() {}
}
let list = new Node(39);
list.next = new Node(27);
list.next.next = new Node(53);
list.next.next.next = new Node(89);
list.popBack();
list.popBack();
```

1. call1：53から89への `next` 辺を選び、Edit → Delete selected → accept。
2. call2：27から53への `next` 辺を選び、Delete selected → accept。
3. Synthesize を押し、除外後の分岐式と `hole0.next = null` がエディタへ反映されたことを確認。

実行経路はブラウザから `localhost:3030/synthesize` への HTTP であり、WASM/Worker 経路は試していない。
新しい要求はローカルサーバーの raw request から `ui-request.json` として保存した。
この要求を同じ変更済み実装へ再送した結果が `ui-response.json` で、全体検証は `passed`、2/2だった。
画面で返った応答そのものの JSON は取得していない。
画面への反映結果は `ui-source-after.js` と `kanon-result.png` に保存した。
このソースと保存済み実演で得たソースが同じであることも確認した。

ローカル Kanon の `document.write` による一部 script の読み込みが初期化エラーになったため、一時 HTTP ハンドラで import の script タグを HTML に展開した。
Kanon のソースや合成時の要求生成処理は変更していない。
新規実演と保存済み実演では、到達不能ノードのグラフ表示などが異なり得るため、要求は別ファイルとして扱う。

## 再実行

除外前の応答と task は、この1行を変更する前に保存した。
除外後はリポジトリのルートで次を実行する。

```sh
cargo run --example run_payload -- docs/evaluation_cases/reruns/2026-11-13-no-penultimate/saved-request.json
cargo run --example run_payload -- docs/evaluation_cases/reruns/2026-11-13-no-penultimate/ui-request.json
node docs/evaluation_cases/reruns/2026-11-13-no-penultimate/compare.mjs
```

`compare.mjs` は同梱した保存済み応答を比較し、`comparison.json` を更新する。
新しく合成した応答を使う場合は、対応する `baseline-response.json` または `without-response.json` を差し替える。

## 既存テストへの影響

`cargo fmt --check`、`cargo clippy --all-targets --all-features`、`git diff --check` は通過した。
ローカル通信を許可した `cargo test --no-fail-fast` は117件成功、3件失敗、1件無視だった。
失敗したテストは次のとおりで、期待値は変更していない。

- `recorded_stage_tests::every_recording_gives_the_expected_results_at_each_stage`
- `whole_method_validation_tests::adopted_pop_back_matches_the_reference_on_unseen_inputs`
- `whole_method_validation_tests::adopted_methods_match_the_reference_after_each_seeded_random_call`

集計は `checks.txt` に保存した。
最初の sandbox 内実行では localhost の bind が禁止され HTTP テストが失敗したため、上記の集計には通信を許可して再実行した結果を使った。
実験用に起動したローカルサーバーは終了した。
