# append・popBack の境界の実演を Kanon で記録（2026-11-19、未コミット）

`tests/generated/` では、Kanon の記録に生成した実演を1件ずつ足して、append と popBack が正しく合成されることを確かめた。
ここでは同じ境界の実演を Kanon の画面で与え、画面から合成・全体検証・エディタへの反映まで通るかを確かめた。
**生成した入力での成功（`tests/generated/`）とは別の証拠として扱う。**

## 構成

| 項目 | 値 |
| --- | --- |
| RefSyn | `7fcebff` に未コミットの変更（走査部品は `nthNextRef` だけ、C1 版アダプター、`equal` の修正）を加えた作業ツリー。`target/debug/refsyn`（ネイティブサーバ、`localhost:3030`） |
| アダプター | `runtime/refsyn-escher-adapter.mjs`（sha256 `53be39fed2a0…`） |
| escher-ts | `4e7c4bc` の `dist`（サブモジュールの作業ツリーには他の変更があるが、`dist` は作り直していない） |
| Kanon | `93e6ba7`（サブモジュール、変更なし）を `python3 -m http.server 8001` で配信 |
| ブラウザ | Claude Code の内蔵ブラウザ。表示を 1440×900 に設定 |
| 合成の経路 | ブラウザから `localhost:3030/synthesize` への HTTP。WASM・Worker の経路は試していない |

## 操作の範囲

画面の操作で行ったこと：

- 呼出しの括弧へのホバーと「set test」のクリック
- 実演窓の Edit、Add Node、Add Edge、Delete selected、accept のクリック
- ノードの配置と辺のドラッグ、ラベルの入力、Literal のチェック、save
- Synthesize のクリック

スクリプトで行ったこと（UI の意味は変えない）：

- エディタへのプログラムの設定（`__$__.editor.setValue`）
- 重なったノードの表示位置の移動（`network.moveNode`、`redraw`、`fit`）
- 状態の読取り（`focusedTestOperations`、`storedTest`、`selectedCallInfo`、`lastSynthesis`、エディタの内容、ノードの画面位置）
- 送信内容と応答の保存。`dispatchSynthesisRequest` を包み、引数をそのまま元の関数へ渡したうえで、リクエストと応答をローカルの保存用サーバ（`127.0.0.1:8765`）へ送った

## 実演

プログラムは元の記録（`tests/recordings/append`、`tests/recordings/popBack`）と同じリストと呼出しに、境界の呼出しを1つ足したものである。

```js
// append
let lst = new Node(39);
lst.next = new Node(27);
lst.append(53);
lst.append(89);
lst.append(46);
let one = new Node(61);   // 追加：長さ1
one.append(74);

// popBack
let list = new Node(39);
list.next = new Node(27);
list.next.next = new Node(53);
list.next.next.next = new Node(89);
list.popBack();
list.popBack();
let two = new Node(58);   // 追加：長さ2
two.next = new Node(33);
two.popBack();
```

元の記録にある呼出し（append の call1〜3、popBack の call1〜2）は、操作の種類・順序・ID・引数まで `tests/recordings/` のリクエストと同じになった（`checks.json`）。
append の call2 は元の記録と同じく、リテラルを先に作り、`next` を `val` より先に張った。

## 結果

| 課題 | 実演 | `lastSynthesis` | 穴の式 | 参照との比較（`tests/recordings/<課題>/reference.mjs` の入力） | 保存したリクエストの再送 |
| --- | --- | --- | --- | --- | --- |
| append | Kanon 4件（元の3件と長さ1） | `applied: true`、全体検証 passed 4/4 | `this.next === null ? this : rec(this.next)` | **15/15** | 同じコード |
| popBack | Kanon 3件（元の2件と長さ2） | `applied: true`、全体検証 passed 3/3 | `nthNext(this, 2) === null ? this : rec(this.next)` | **12/12** | 同じコード |

穴の式は `tests/generated/` の生成入力から得たものと同じだった。
反映後、Kanon はプログラムを再実行し、エディタ上の各呼出しの括弧が緑で表示された（スクリーンショットで目視）。
テストの通過状態を表す内部の値や、実行後の図は読み取っていない。
したがって、ここで確かめたのは **画面の操作の記録から、合成・全体検証・エディタへの反映まで** である。「Kanon 上での実行結果まで確認した」とは書かない。

### 参照との比較（15件・12件）の中身

- 入力：`tests/recordings/lists.mjs`。リストの長さは 1、2、3、5、8（popBack は 2 以上）。受け手はリストの先頭で、周りの形が3通りある。
  - head：受け手を指す別名の根があるだけ
  - interior：受け手の前に2つのノードがあり、受け手を指している
  - shared：別のノードがリストの中央を指し、切り離された2ノードのリストもある
  - 値は `[39, -27, 0, 53, -27, 89, 0, 46]` を回したもので、0・負の数・重複を含む。append の引数は -1 または 10k。
- 実演にない長さ：append は 5 と 8（実演は 2・3・4 と 1）、popBack も 5 と 8（実演は 4・3 と 2）。
- 比べたもの（`scripts/compare_with_reference.mjs`）：呼出しの後に根・受け手・引数から到達できる全オブジェクトの全フィールド。オブジェクトはたどる順序で名前を付けて比べるので、値だけでなく、どのオブジェクトを指しているか（共有・同一性）も比べる。返り値または投げた例外も比べる。生成されたが到達できないオブジェクトは見ない。
- 由来：この入力は 2026-10-17（`0c1e9d6`）に書かれたもので、今回の実演の追加より前からある。ただし開発中に繰り返し使っており、実演を足す動機になった失敗もこの入力で見つけた。**開発に使っていない独立した最終評価ではない。**
- 同じ穴の式は、論文評価用の入力（`Obj{f,g}`）に生成した実演を足した場合にも得られ、そちらは `tests/whole_method_validation_tests.rs` のより大きな比較を通る（append 531件、popBack 72件、長さ32まで。5つのメソッドを混ぜたランダムな呼出し列 288本・14,400回のうち append 2,844回、popBack 2,733回）。これも 2026-10-17（`e10f2ad`）からある入力で、同じ注意が当てはまる。Kanon で記録した入力そのものはこの比較にかけていない。
- 論文の最終評価に使うなら、条件を固定したあとで別の入力集合で確かめる必要がある。

## 実験時点の状態（`state/`）

RefSyn 本体とアダプターは未コミットのため、リクエストと応答だけでは同じ探索を再現できない。実験時点の状態を保存した。

- `refsyn-tracked.diff`：ベース `7fcebff` に対する `src/`・`runtime/`・Cargo ファイルの差分
- `refsyn-untracked.diff`：新しく足した `runtime/` のテスト
- `escher-ts-uncommitted.diff`、`escher-ts-status.txt`：escher-ts（`4e7c4bc`）の未コミットの変更（README と `web/` だけで、使った `dist` には入っていない）
- `environment.json`：各リビジョン、アダプターと `dist/index.js` の sha256、探索設定、popBack の task の部品一覧、node・rustc・OS

再送で同じコードが返ったことは、その時点での再現の確認であり、将来の再現を保証するものではない。
`environment.json` のサーバーバイナリの sha256 は保存時のもので、実行後に cargo が再リンクしている（`src/` は変えていない）。
**この記録で実際に使ったサーバーの実行ファイルのハッシュは、起動前に取っておらず不明である。** その後の最終評価と Kanon での実行確認（`../2026-11-19-final-eval/`）では、起動前にハッシュを記録した。

ファイル：

- `<課題>-request.json`：画面から送られたリクエスト
- `<課題>-response.json`：その応答
- `<課題>-source-after.json`：反映後のエディタの内容
- `checks.json`：操作列の一致、参照との比較、再送の結果

popBack は最初に、送信内容を保存せずに一度通した。反映後のソース（`popBack-first-run-source-after.json`）は、保存付きで記録し直した2回目と同じだった。

## 見つかったこと

- Kanon `93e6ba7` では、Add Node のポップアップが前回の Literal のチェックを解除しない（2026-11-12 に見つかり、ta-yoshi02/Kanon#11 で修正されたもの。この版には入っていない）。今回は、毎回チェック状態を読み取ってから正しい状態にクリックし直した。記録された操作に `isLiteral` の誤りはない。
- 先に accept した実演の結果が、後の呼出しの実演前の状態に反映されていた（popBack の call2 の前は 39→27→53）。元の記録と同じ挙動である。

## 示さないこと

- 利用者が適切な実演を自分で選び、操作できるか（今回は手順と足す実演を知ったうえでの記録）
- 反映したコードを Kanon 上で実行した結果の図
- WASM・Worker の経路、公開 Pages での動作（今回はネイティブ版サーバーだけ）
- 「境界の実演を足せば一般に再帰が合成できる」こと。今回の部品・探索設定・既存の実演との組合せで成り立った結果である
- 他の課題、他の境界、記録した値以外の入力での正しさ（参照との比較は有限の入力集合である）
