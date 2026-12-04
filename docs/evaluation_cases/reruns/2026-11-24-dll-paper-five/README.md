# 双方向リスト版の論文5メソッド：実演の数・長さの掃引（2026-11-24、未コミット）

実行前に決めた条件は `PREREGISTRATION.md`。主結果はその条件で1回だけ実行したもので、次のファイルにある。

- `results-sweep-default.json`、`results-sweep-alt.json`
- 境界の診断：`results-diag-*.json`

結果を見たあとに行った確認は「開発用」として `dev/` に分けた。

- `dev/single-control/`：単方向の掃引を、同じ実行ファイル・アダプターで流し直した対照
- `dev/why-not-recursive/`：尺度ごとの探索結果の調査

## 何をしたか

単方向の論文の5メソッドに対応する、双方向リスト `DNode { val, next, prev }` の5メソッドを合成した。

| 双方向版 | 単方向版 | 書く参照 |
| --- | --- | --- |
| `dllPushBack(x)` | append | `m.val`、`m.prev = last`、`last.next = m` |
| `dllPopBack()` | popBack | `p.next = null`、`last.prev = null` |
| `dllSetAt(i, x)` | setAt | `n_i.val = x` |
| `dllInsert(i, x)` | insert | `m.val`、`m.prev = a`、`m.next = b`、`a.next = m`、`b.prev = m` |
| `dllPrepend(x)` | prepend | `m.val`、`m.next = this`、`this.prev = m`、m を返す |

- 合成器は作業ツリーの RefSyn をそのまま使った。
  - 走査部品は `nthNextRef` だけ、アダプターは C1 版、予算は既定値。
  - 実行ファイルは作業ツリーから作り直したコピーを使った。
  - 毎回の合成の前にランタイムのハッシュを確かめた。変化はなかった（`results-*.json` の `pinned`）。
- 実演は、参照実装から生成した編集列である（`gen.mjs`）。
  - 1〜3項目のすべての組合せを、短い順、1項目に1件、別々のリストで与えた。
  - 項目は長さ、または長さ6のリストでの添字である。
  - 値は二通り：`default` は0・負数を含む、`alt` はすべて異なる正の数。
- 合成は173通り × 値2通りで、計346回。全体検証を通らなかったものは0件だった。
  - 1回あたりの時間は最大3.7秒（dllPushBack）。ほかの4メソッドは0.6秒以下だった。
- 評価用入力は単方向の `heldout.mjs` と同じ作り方にし、`prev` を整合させた。
  - 長さは1〜12（8通り）、配置は3通り：`head`、`interior`、`shared`。
  - 入力の数：dllPushBack 24、dllPopBack 21、dllSetAt 132、dllInsert 132、dllPrepend 24。
  - 比較の対象：切り離したノードを含む全オブジェクトのフィールド、返り値、例外、同一性。

## 結果：評価用入力すべてで正しくなった組合せ

「単方向」の列は、同じ実行ファイル・アダプターで流し直した対照（`dev/single-control/`）である。11-18 の単方向の掃引の `nth` の結果と、両方の値の組で集合まで完全に一致した。

| メソッド | 値 | 1件 | 2件 | 3件 | 正しくなった組合せ（双方向） | 単方向（対照） |
| --- | --- | --- | --- | --- | --- | --- |
| dllPushBack | default | 0/6 | 0/15 | 0/20 | **なし** | {1,3,6}、{1,4,5}、{1,4,6}、{1,5,6} |
| dllPushBack | alt | 0/6 | 0/15 | 4/20 | {1,3,6}、{1,4,5}、{1,4,6}、{1,5,6} | 左の4つと {1,3,4}、{1,3,5} |
| dllPopBack | default | 0/5 | 0/10 | 6/10 | 2を含む3件すべて | {2,6} と、2を含む3件すべて |
| dllPopBack | alt | 0/5 | 0/10 | 6/10 | 2を含む3件すべて | {2,6} と、2を含む3件すべて |
| dllSetAt | 両方 | 4/6 | 14/15 | 20/20 | {0}、{1}、{0,1} 以外のすべて（38/41） | 同じ（38/41） |
| dllInsert | 両方 | 0/5 | 0/10 | 0/10 | **なし**（主指標） | {0}、{1}、{0,1} 以外のすべて（22/25） |
| dllInsert（末尾への挿入を除く、副次） | 両方 | 3/5 | 10/10 | 10/10 | {0}、{1} 以外のすべて（23/25） | — |
| dllPrepend | 両方 | 6/6 | 15/15 | 20/20 | すべて（41/41） | 同じ（41/41） |

- dllSetAt・dllInsert・dllPrepend は、`default` と `alt` で正しくなった集合が完全に一致した。
- `prev` だけが参照と異なる不一致は、346回のどの評価でも0件だった。不一致はすべて次のどちらかである。
  - 例外（`TypeError`）
  - `val`・`next` を含む状態の違い

## 代表的な式（`node analyze.mjs --rows`、`rows.txt`。`nthNext(this, k)` の k は定数に直した）

| メソッド・値 | 実演 | 評価用入力 | 位置を決める穴の式 | 正しく動く範囲 |
| --- | --- | --- | --- | --- |
| dllPushBack・alt | {1,4,5} | 24/24 | `this.next === null ? this : rec(this.next)` | すべての長さ |
| dllPushBack・default | {1,4,5} | 2/24 | `this.val === 0 ? nthNext(this,3) : (this.next !== null ? nthNext(this,4) : this)` | 値と長さの偶然の一致だけ |
| dllPushBack・両方 | {2,3,4} | 21/24 | `nthNext(this,2) === null ? this.next : rec(this.next)` | 長さ2以上（長さ1で例外） |
| dllPushBack・両方 | {3,4,5} | 18/24 | `nthNext(this,3) === null ? nthNext(this,2) : rec(this.next)` | 長さ3以上 |
| dllPushBack・alt | {1,3,4} | 9/24 | `this.next === null ? this : (nthNext(this,3) === null ? nthNext(this,2) : nthNext(this,3))` | 長さ1、3、4 |
| dllPopBack・両方 | {2,3,4} | 21/21 | `nthNext(this,2) === null ? this : rec(this.next)`、もう一方の穴は `hole0.next` | すべての長さ |
| dllPopBack・default | {2,6} | 2/21 | `this.val === 0 ? nthNext(this,4) : this` | 偶然の一致だけ |
| dllPopBack・alt | {2,6} | 6/21 | `this.next.next !== null ? nthNext(this,4) : this` | 長さ2、6 |
| dllPopBack・両方 | {3,4,5} | 18/21 | `nthNext(this,3) === null ? this.next : rec(this.next)` | 長さ3以上 |
| dllSetAt | {2} | 132/132 | `nthNext(this, i)` | すべての添字 |
| dllSetAt | {0,1} | 45/132 | `i === 0 ? this : this.next` | 添字0、1 |
| dllInsert | {2} | 108/132 | `nthNext(this, i + 1)`（後続 b）、`hole1.prev`（a） | 末尾以外のすべての添字。末尾で例外 |
| dllInsert | {0} | 21/132 | `this.next`、`this` | 添字0（末尾を除く） |
| dllInsert | {1} | 18/132 | `nthNext(this, i + 1)`、`this.next` | 添字1（末尾を除く） |
| dllPrepend | 任意 | 24/24 | `x`、`this` | すべて |

- dllInsert は、a を `nthNext(this, i)` ではなく `b.prev` で求めている。
  - 位置は後続 b だけで決め、もう一方は双方向の逆向きの参照で得た。
  - 単方向版は2つの穴をどちらも `nthNext` で埋めた。
- dllPopBack の2つ目の穴（切り離す末尾）は `hole0.next` で、`prev` は使っていない。

## 単方向版との比較

| メソッド | 単方向（`nthNextRef` あり）で十分な実演 | 双方向で十分な実演 | 違い |
| --- | --- | --- | --- |
| prepend | 任意の1件 | 任意の1件 | なし |
| setAt | 添字2以上の1件 | 添字2以上の1件 | なし（集合も同じ） |
| insert | 添字2以上の1件 | **なし**（主指標）。末尾を除けば、添字2以上の1件、または異なる2件 | 末尾への挿入が書けない（下記） |
| append | 長さ1 ＋ 長さの異なる2件（値によっては {1,3,4}、{1,3,5} も） | 値 `alt` では長さ1 ＋ 長さの異なる2件で、うち1件は長さ4以上か長さ6。値 `default` では見つからない | 必要な実演が増え、値の偶然の一致に弱くなった |
| popBack | 長さ2 ＋ 長さ6（2件）、または長さ2 ＋ 異なる2件 | 長さ2 ＋ 異なる2件（3件）だけ | 2件の {2,6} が使えなくなった |

### 合成できなかったメソッドと、失敗した段階

どのメソッドも、操作グラフの拒否・探索の失敗・全体検証の失敗は0件だった。主指標で失敗したものは、すべて全体検証を通ったうえでの**過適合**か、**表せない入力**である。

#### dllInsert：末尾への挿入を、実演でもメソッドでも表せない

- **過適合ではなく、合成の対象の外である。** 24件の不一致は、すべて末尾への挿入（評価用入力のうち i = 長さ − 1 の24件）での `TypeError` だった。
  - 合成されたメソッドは、固定の書込み `hole1.prev = created0` を必ず行う。
  - 末尾では hole1（後続）が null なので、例外になる。
  - 正しく動かすには「後続があるときだけ書く」という、入力によって書込みの数が変わる更新が要る。RefSyn の合成するメソッドの形（固定の書込みの列）では表せない。
  - 単方向版では末尾でも `added.next = null` という同じ数の書込みで済むので、この問題が起きない。
- **末尾の実演は拒否される**（境界の診断、両方の値で同じ）。

  | 実演の添字 | 結果 |
  | --- | --- |
  | {2,5}、{0,3,5} | HTTP 400。`demonstration 2: the operation graph is not isomorphic to the first one (3 vertices and 3 writes vs 4 and 5)` |
  | {5} だけ | 合成される（`m.prev = nthNext(this, i)`、`a.next = m`）。末尾への挿入の24件だけで正しく、ほかの108件で誤る |

  末尾と末尾以外を一つのメソッドにまとめる実演の与え方はない。

#### dllPushBack（値 default）・dllPopBack の {2,6}：値への過適合

全体検証は通り、評価用入力で誤る。原因は開発用の調査（`dev/why-not-recursive/`）で切り分けた。

- **値の偶然の一致。**
  - `default` の値では、2件目の実演の受け手の値がいつも0になる（`VALS[3] = 0`）。
  - そのため `this.val === 0` が「2件目の実演か」を見分ける安い条件になる。単方向でも同じ値を使っている。
- **双方向では、同じ再帰式が1だけ高くつく。** 尺度ごとの探索結果は次のとおり（`per-measure-*.json`）。

  | 課題 | 尺度 `{next}` の結果 | コスト | レベル |
  | --- | --- | --- | --- |
  | 単方向 append {1,4,5}・default | `this.next === null ? this : rec(this.next)` | 18 | 11 |
  | 双方向 dllPushBack {1,4,5}・alt | 同じ形の再帰式 | **19** | **12** |
  | 双方向 dllPushBack {1,4,5}・default | `this.val === 0 ? … : …` の分岐式 | 31 | 11 |
  | 単方向 popBack {2,6}・default | `nthNext(this,2) === null ? this : rec(this.next)` | 18 | 8 |
  | 双方向 dllPopBack {2,3,4}・default | 同じ形の再帰式 | **19** | 9 |
  | 双方向 dllPopBack {2,6}・default | `this.val === 0 ? nthNext(this,4) : this` | 18 | 9 |

  - 表示上は同じ式でも、双方向ではコストが1高い。
  - 再帰呼出しにはすべてのヒープ引数を渡すので、`prevHeap` が1つ増える分と考えられる（escher-ts のコストの定義までは確かめていない）。
- **探索は、最初に解が見つかったレベルの式を返す。**
  - dllPushBack・default では、レベル11でコスト31の分岐式が見つかった。そのため、コスト19の再帰式（レベル12）まで進まなかった。
  - 値 `alt` では、レベル11に合う分岐式がないので、レベル12の再帰式が選ばれた。
  - dllPopBack {2,6} では、分岐式（18）が再帰式（19）よりコストでも安い。
- 時間制限は関係ない。調べた課題は、穴1つの全尺度を合わせて0.03〜1.2秒で終わり、尺度ごとの2秒に届いていない。
- 4つの尺度（`{next}`、`{prev}`、`{next,prev}`、整数の引数）を順に試すことは、結果を変えていない。`{next}` 以外の尺度では再帰式が受理されず、どれも同じか高い分岐式を返した。

**まとめると**：ポインタのフィールドが1つ増えると、再帰式が1レベル遅く・1高くなる。その差の分だけ、値や長さの偶然の一致で実演を見分ける分岐式が勝ちやすくなる。必要な実演が増えたのはこのためである。

## 限界

- 実演は参照実装から生成した編集列で、Kanon の画面での記録ではない。
- 各組合せ1回ずつの実行である。
  - 生成の規則と合成は決定的で、11-18 の単方向の掃引と対照の再実行は集合まで一致した。
  - 時間制限に依存した結果はない（最大3.7秒）。それでも、繰り返して確かめてはいない。
- 結果は、部品の集合（`nthNextRef` だけ）と既定の予算（`maxCost=20`、尺度ごとに2秒、`searchSizeFactor=3`）に依存する。
- 値の組は二通りだけである。`default` の値には、2件目の受け手が0になる偏りがある。単方向の掃引と同じ組なので比較には使えるが、「値によっては合成できない」の一般的な大きさは測れていない。
- 実演の形は、短い順・先頭が受け手・1項目1件に固定した。
- dllPrepend の `interior`（受け手に前のノードがある）は、参照実装の定義（受け手の `prev` を上書きする）で比べた。リストとして整合的な前への挿入とは別の意味である。
- 原因の調査（`dev/why-not-recursive/`）は結果を見たあとで行った開発用で、代表的な課題だけである。
  - 方法：アダプターのコピーに1行のログを足し、尺度ごとの結果を出した。リポジトリのファイルは変えていない。
  - コストの差がヒープ引数によることは推定である。

## ファイル

| ファイル | 内容 |
| --- | --- |
| `PREREGISTRATION.md` | 実行前の条件・入力・参照実装・予想と、変更記録 |
| `programs.mjs` | 参照実装、掃引の項目、評価用入力 |
| `gen.mjs` | 要求と `refs/` の生成 |
| `run.py` | 掃引と境界の診断（ハッシュの確認つき） |
| `analyze.mjs` | 集計（`summary.json`、`rows.txt`） |
| `results-sweep-{default,alt}.json`、`results-diag-{default,alt}.json` | 主結果 |
| `requests/`、`responses/` | 要求と応答（応答は主な項目だけ） |
| `run.log` | 実行時の出力 |
| `dev/single-control/` | 開発用：単方向の掃引の再実行（対照） |
| `dev/why-not-recursive/` | 開発用：尺度ごとの探索結果の調査 |
