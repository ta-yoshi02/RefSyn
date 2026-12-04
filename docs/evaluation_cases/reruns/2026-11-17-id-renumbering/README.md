# penultimateRef: 参照 ID の付け替えによる合成結果の比較

## 入力

- `original.json`: yudaitnb/escher-ts のコミット `192a456542f89c0d606356069d7d2c8907a75c1e` の `examples/benchmarks-dllist/penultimateRef.json`。整形のみ変更。
- `renumbered.json`: 各例のノード数を n として ID を p(i)=n-1-i に付け替えたもの。null (-1) は保持。
- ノード配列 nodeHeap/nextHeap/prevHeap の要素位置、各 next/prev 参照、thisRef、期待出力を一貫して変更。valueHeap と、それを指す value 参照は別の添字空間なので変更しない。
- 例の追加・削除、構造や値、部品集合の変更はない。これは公開 penultimateRef ベンチマークの比較であり、RefSyn の popBack 穴問題そのものではない。

4ノードの例は、元が `3 -> 2 -> 1 -> 0 -> null`（開始3、期待出力1）、反転後が `0 -> 1 -> 2 -> 3 -> null`（開始0、期待出力2）。

## 共著者の環境での実行

Node.js >=20 と pnpm を用意する。package.json の指定は pnpm@10.30.1。
このフォルダ一式を任意の場所に置き、以下を実行する。

```sh
git clone https://github.com/yudaitnb/escher-ts.git
cd escher-ts
git checkout 192a456542f89c0d606356069d7d2c8907a75c1e
pnpm install --frozen-lockfile
pnpm build
node /絶対パス/2026-11-17-id-renumbering/run.mjs "$PWD"
```

任意の入力を試す場合は JSON のパスを追加する。

```sh
node /絶対パス/2026-11-17-id-renumbering/run.mjs "$PWD" /絶対パス/edited.json
```

RefSyn の既存チェックアウトなら、リポジトリ直下から実行する。

```sh
pnpm --dir external/escher-ts build
node docs/evaluation_cases/reruns/2026-11-17-id-renumbering/run.mjs external/escher-ts
```

`run.mjs` は JSON のロード、AscendRec の呼出し、結果表示だけを行う。減少検査は有効で `anyArgSmaller` を使用する。設定は公開 Web UI の比較条件に合わせてあり、ヒープ引数の不変位置指定は空配列。これは現在の設定の再現であり、将来の推奨設定ではない。JSON の oracle 本体を解として渡す処理はない。

## 比較するコード

以下のリンクはすべて fork 元の固定コミット。

- [参照の比較: value.ts L245–257](https://github.com/yudaitnb/escher-ts/blob/192a456542f89c0d606356069d7d2c8907a75c1e/src/types/value.ts#L245): ref は `Math.abs(left.value) < Math.abs(right.value)`。ヒープの到達関係は参照しない。list は長さを比較。
- [引数列の比較: component.ts L24](https://github.com/yudaitnb/escher-ts/blob/192a456542f89c0d606356069d7d2c8907a75c1e/src/components/component.ts#L24): `anyArgSmaller`。どの引数も大きくならず、少なくとも一つが小さいことを要求。
- [合成時: synthesizer.ts L133](https://github.com/yudaitnb/escher-ts/blob/192a456542f89c0d606356069d7d2c8907a75c1e/src/synthesis/ascendrec/synthesizer.ts#L133): 再帰候補の引数と、その例の最上位入力を比較。L235 で不合格を error 値にする。
- [候補の再帰評価: component.ts L192](https://github.com/yudaitnb/escher-ts/blob/192a456542f89c0d606356069d7d2c8907a75c1e/src/components/component.ts#L192): `recursiveImpl` の L211 で直前の呼出し引数と比較。これは escher-ts 内の評価であり、翻訳後 JS に自動的に同じ検査が入るという意味ではない。
- [デフォルト設定](https://github.com/yudaitnb/escher-ts/blob/192a456542f89c0d606356069d7d2c8907a75c1e/src/synthesis/common/config.ts#L16): 検査は有効。
- [Web UI の設定](https://github.com/yudaitnb/escher-ts/blob/192a456542f89c0d606356069d7d2c8907a75c1e/web/src/main.js#L313): 検査を明示的に有効化。

同じヒープ配列を渡す再帰では配列長は変わらない。元の `3 -> 2` は参照の絶対値が減るため通る。反転後の `0 -> 1` は増えるため拒否される。null=-1 の絶対値は1なので、null が最小という定義でもない。

## 確認結果（2026-11-17）

Node v22.17.0。fork 元は git archive で一時ディレクトリに展開し、ローカルの依存を使用して TypeScript をビルドした。新規 pnpm install 自体はこの検証では実行していない。

| 入力 | fork 元 192a456 | 現行版 4e7c4bc |
|---|---|---|
| original.json | 成功、コスト24、自己再帰あり | 同左 |
| renumbered.json | 成功、コスト32、自己再帰なし | 同左 |

完全な式・設定は `upstream-results.txt` と `current-results.txt` に保存。

注意:

- `maxCost: 24` にしても、今回返った条件分岐全体のコストは32になった。この設定を最終プログラム全体の厳密な上限と解釈してはいけない。
- 成功は与えた例への適合を指す。汎化、最小コスト、RefSyn への翻訳・全体検証の成功を保証しない。
- ID の付け替えだけで結果が変わることと、比較コードが next の向きによって再帰を拒否することを確認する実験。作者の意図や、すべての探索経路で再帰解が不可能という主張ではない。
- エンジンのコードは変更していない。
