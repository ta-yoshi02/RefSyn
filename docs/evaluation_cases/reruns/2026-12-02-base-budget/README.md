# 走査部品なしで、予算と実演を増やした合成（2026-12-02〜03）

問い：`last_ptr`、`penultimateRef`、`nthNextRef`、`findByValueRef` を一つも与えず、基本部品（`isNull`、`equal`、`and`、`or`、`not`、`isZero`、`isNonNeg`、`zero`、`inc`、`dec`）とフィールドの部品だけで、論文の5メソッドを合成できるか。できないなら、足りないのは時間か、実演か。

条件は `PREREGISTRATION.md` に、実行前に書いた。A2 条件、引数を落とした診断、部品を絞った条件 U は、結果を見てから加えた開発用の実験である。

- RefSyn：`eval/nth-only-recursion-measures`（9aea03c、C1 版アダプター、未 push）の worktree。部品は `runner.mjs` が4部品を除く（各実行の `components.jsonl`）。
- escher-ts：`4e7c4bc` の dist。`maxCost=20`、`searchSizeFactor=3`。尺度ごとの時間を 2 s、30 s、300 s（A2 は 300 s、600 s）にした。
- 評価：`heldout.mjs`（11-18 の `counterexamples/heldout.mjs` と同じ入力）。

## 結果1：時間を増やした場合（`run.py` → `results.jsonl`）

| メソッド | 実演 | 2 s | 30 s | 300 s |
| --- | --- | --- | --- | --- |
| setAt | R（記録3件） | 57/132 | 57/132 | 57/132 |
| setAt | A（＋2件） | **132/132** | 同左 | 同左 |
| append | R（記録3件） | 21/24 | 21/24 | 21/24 |
| append | A（＋長さ1） | **24/24** | 同左 | 同左 |
| prepend | R（記録） | **24/24** | 同左 | 同左 |
| popBack | R（記録2件） | 6/21 | 6/21 | 6/21 |
| popBack | A（＋長さ2・5） | **21/21** | 同左 | 同左 |
| insert | R（記録3件） | 63/132 | 63/132 | 63/132 |
| insert | A（＋長さ6で i=4） | 合成失敗（h1・h2） | 合成失敗（h2） | 全体検証は通るが **75/132** |
| insert | A2（A＋長さ5で i=3、長さ8で i=6） | – | – | 300 s・600 s とも **メモリ不足**（8 GB、約3分） |

- insert 以外の4メソッドは、時間に関係なく、境界の反例を足せば評価用入力で全件一致した。R の誤りは過適合で、時間を増やしても変わらない（探索は最初に見つかったレベルで止まる）。
- insert の A は、300 s で insert_h2 が `i = 0, 1, 2` を場合分けし、それ以外は4つ先を返す分岐式になった。実演の添字 {0, 2, 1, 4} への過適合である。
- 実演を2件足した A2 では、時間切れになる前に node のヒープが尽きた。

## 結果2：どこで止まるか（`probe-hole.mjs` → `probes/`）

A2 の課題（`tasks/insert_1796183436_*.json`）で、穴を一つずつ 8 GB で探索した。

| 穴 | 引数 | 結果 |
| --- | --- | --- |
| insert_h1 | `i, arg, created0, hole0` | 92 s で正しい再帰式（レベル13、最大 4.6 GB） |
| insert_h2 | `i, arg, created0, hole0, hole1` | レベル11で 0.4 GB、12で 3.9 GB、**13 でメモリ不足**。正しい式にはレベル14が要る |
| insert_h2 | 全例で値が等しい引数を落とす（`hole0` = `arg`） | レベル12で 2.6 GB、13 でメモリ不足 |
| insert_h2 | `i` だけ | **0.15 s で正しい再帰式** `if isZero(i) then this else insert_h2(this.next, dec(i))` |

引数を `i` だけにした穴を、実演の少ない課題でも試した。

| 実演 | insert_h1（`i` だけ） | insert_h2（`i` だけ） |
| --- | --- | --- |
| A（4件） | 0.08 s で正しい再帰式 | 0.09 s で正しい再帰式 |
| R（記録3件、i = 0, 2, 1） | 0.06 s で正しい再帰式 | i = 0, 1, 2 の分岐式（過適合） |

## insert_h2 の想定解と、レベル14になる理由

insert は `created0 = new Node(); created0.val = h0; created0.next = h1; h2.next = created0` に分解される。h2 は「i 番目の節点」である。

```
insert_h2(this, nodeHeap, nextHeap, valHeap, i, arg, created0, hole0, hole1) =
  if isZero(i) then this
  else insert_h2(nextOf(this, nodeHeap, nextHeap), nodeHeap, nextHeap, valHeap,
                 dec(i), arg, created0, hole0, hole1)
```

escher-ts のコストは、変数が1、部品の適用が「1＋引数のコストの和」である。レベル L で、コスト L の項を下から列挙する。if 式は、レベル L までの項を葉として、別の探索で組み立てる（if 式全体のコストは 3L まで）。したがって、必要なレベルは、葉の中で最も高いコストで決まる。最も高い葉は再帰呼出しである。

| 部分 | コスト |
| --- | --- |
| 再帰呼出しそのもの | 1 |
| `nextOf(this, nodeHeap, nextHeap)` | 4 |
| ヒープ3つ（不変の引数として、そのまま渡す） | 3 |
| `dec(i)` | 2 |
| `arg`、`created0`、`hole0`、`hole1`（使わないが、引数の欄を埋める必要がある） | 4 |
| **合計** | **14** |

引数を `i` だけにすると、最後の4がなくなり、レベル10になる（結果2の 0.15 s）。insert_h1 は引数が1つ少ないので13である。条件 `isZero(i)` は2、`this` は1なので、レベルを決めない。

使わない引数の欄は、同じ変数でなくてもよい。その型のどの項でも埋められる。実際に得られた式は `…, dec(@i), @i, @thisRef, @i, @thisRef)` で、`arg` の欄に `i`、`created0` の欄に `this` が入っている。この欄の選び方が、レベル10以降の再帰の候補を掛け算で増やす。

## 結果3：部品を絞った場合（`probe-hole.mjs` の `KEEP`、`runner.mjs` の `LIB_KEEP`）

A2 の課題の insert_h2 を、**引数5個をすべて残したまま**、部品の集合だけを変えて探索した（8 GB、各尺度 600 s）。フィールドの部品は `nextOf`、`hasNext`、`valOf`、`hasVal` である。pool は、そのレベルに登録された項の数である。

| ライブラリ部品 | レベル12の pool／ヒープ | 結果 |
| --- | --- | --- |
| 全部（10個） | 13610／3.9 GB | レベル13でメモリ不足 |
| `zero`、`inc` を除く | 1874／0.6 GB | メモリ不足（レベル13で 2.3 GB） |
| `equal`、`and`、`or`、`not`、`isNonNeg` を除く | 11664／0.5 GB | メモリ不足（レベル13で 2.5 GB） |
| `zero` だけを除く | 4034／1.0 GB | メモリ不足 |
| `inc` だけを除く | 6320／2.1 GB | メモリ不足 |
| **U：`isNull`、`isZero`、`dec`** | 1296／0.08 GB | **16.7 s で正しい再帰式**（レベル14、最大 1.4 GB） |
| `isZero`、`dec`、`nextOf` だけ（フィールドの部品も絞る） | 864／0.06 GB | 9.8 s で正しい再帰式 |

- 整数を作る部品（`zero`、`inc`）は、再帰呼出しの整数の欄（`i`、`arg`、`hole0`）の候補を増やす。pool はこれで約7倍になる。
- 真偽値の部品は、pool をあまり増やさない。それでも、同じ pool の大きさで比べると、ヒープが数倍になる（if 式の条件の探索）。
- **どちらか一方を除くだけでは足りず、両方を除いて、はじめてレベル14に届いた。**

U を5メソッドすべてに同じように使い、`run.py` で走らせた（`TAG=U`、`results-U.jsonl`）。予想は実行前に `PREREGISTRATION.md` に書いた。予想はすべて当たった。

| メソッド | 実演 | 2 s | 30 s | 300 s |
| --- | --- | --- | --- | --- |
| setAt | R／A | 57/132／**132/132** | 同左 | 同左 |
| append | R／A | 21/24／**24/24** | 同左 | 同左 |
| prepend | R | **24/24** | 同左 | 同左 |
| popBack | R／A | 6/21／**21/21** | 同左 | 同左 |
| insert | R | 63/132 | 63/132 | 63/132 |
| insert | A | 合成失敗 | 75/132（17 s） | 75/132 |
| insert | A2 | 合成失敗 | **132/132**（60 s） | **132/132**（48 s） |

insert の A は、部品を絞っても過適合のままである。4つ先を返す葉（`nextOf` を4回適用、コスト13）が、レベル13で見つかる。レベル14の再帰式より先に見つかるので、探索はそこで止まる。A2 は、`i = 6` を列挙するにはコスト19の葉が要る。そのため、レベル14の再帰式が先に見つかる。

## 結果4：部品は減らさず、そのまま渡す引数をコスト0にした場合（条件 P）

再帰呼出しで、引数を自分と同じ位置にそのまま渡す欄をコスト0にした。それ以外の項を入れる欄は、今までどおりのコストである。escher-ts 本体（submodule）は変えず、`patch_passthrough.py` で dist の複製を書き換え、worktree の `external/escher-ts` をその複製につないだ。この変更は `ESCHER_TS_FREE_PASSTHROUGH=1` のときだけ有効になる。無効にしたときは、条件 U の診断と同じ結果（9.7 s、同じ式）になることを確かめた。部品は走査部品を除く全部（`zero`、`inc`、`equal` などを含む）を与えた。予想は実行前に `PREREGISTRATION.md` に書いた。

A2 の insert_h2 を、引数5個・部品全部で探索すると、**8.7 s で正しい式**になった（レベル6）。

```
if isZero(i) then this
else nextOf(insert_h2(this, nodeHeap, nextHeap, valHeap, dec(i), arg, created0, hole0, hole1), nodeHeap, nodeHeap)
```

想定解とは形が違う。`this` は変えず、`i` を減らして再帰し、その結果の次の節点を返す（「i 番目の節点は (i−1) 番目の節点の次」）。尺度は整数の引数である。再帰呼出しのコストは、呼出しの1と `dec(i)` の2だけで3になる。

5メソッド（`TAG=P`、`results-P.jsonl`）：

| メソッド | 実演 | 2 s | 30 s | 300 s |
| --- | --- | --- | --- | --- |
| setAt | R（記録だけ） | **132/132** | 同左 | 同左 |
| setAt | A | **132/132** | 同左 | 同左 |
| insert | R（記録だけ） | **132/132**（5 s） | 同左 | 同左 |
| insert | A | **132/132** | 同左 | 同左 |
| insert | A2 | 合成失敗（時間切れ） | **132/132**（12 s） | 同左 |
| append | R／A | 21/24／**24/24** | 同左 | 同左 |
| prepend | R | **24/24** | 同左 | 同左 |
| popBack | R／A | 6/21／**21/21** | 同左 | 同左 |

- **setAt と insert は、Kanon の記録だけで、評価用入力の全件に一致した。** 再帰式が分岐を並べた式より安くなったので、添字を列挙する過適合が起きなくなった。setAt_h0 も同じ形の再帰式である。
- append と popBack の R は変わらない。append は長さ1の境界の実演がない。popBack は実演が2件しかなく、再帰を使わない分岐式が先に合う。どちらも、反例の実演 A を足せば全件一致する。
- 予想は、R の setAt と insert について「なるかもしれない」と書いたものが当たった。それ以外も予想どおりだった。

### ヒープだけをコスト0にした場合（2026-12-03）

条件 P を狭めて、再帰呼出しのヒープの欄（不変の引数）だけをコスト0にした（`ESCHER_TS_FREE_PASSTHROUGH=heaps`）。ヒープは位置で決まる（`recursiveInvariantArgIndices`）ので、`nodeHeap` と `nextHeap` を取り違えることはない。明示的な引数の欄は、今までどおりのコストである。

| 規則 | insert_h2（A2、部品全部、引数5個、8 GB） |
| --- | --- |
| 引数をそのまま渡す欄はすべてコスト0（P） | 11.2 s で正しい式（レベル6） |
| ヒープの欄だけコスト0 | レベル10で pool 49826・6.1 GB、その後メモリ不足 |

ヒープだけを無料にしても、`nextOf(insert_h2(this, …, dec(i), arg, created0, hole0, hole1))` のコストは10残る。そのうえ、使わない4個の欄の候補の組合せも残る。効いているのは、ヒープの3ではなく、明示的な引数の欄のほうである。

### コストは Escher のまま、穴の引数をメソッドの引数だけにした場合（2026-12-03）

RefSyn が分解で作った変数（新しい節点 `created0`、前の穴の値 `hole0`、`hole1`）を穴の引数から外し、メソッドの引数（`i`、`arg`）だけを残した。コストの規則は Escher のままで、部品は全部（`DROP=created0,hole0,hole1`、A2 の課題）。

| 穴 | 結果 |
| --- | --- |
| insert_h1 | 1.2 s で正しい再帰式 |
| insert_h2 | 1.6 s で正しい再帰式 `if isZero(i) then this else insert_h2(nextOf(this), …, dec(i), i)` |

外す引数は、名前ではなく「RefSyn が作ったものか、メソッドの引数か」で決まる。`i` だけを残した操作とは違う。ただし、作った変数が要る穴（たとえば双方向リストで `created0` を使う穴）では、この署名では合成できない。その場合に作った変数を足していく手順は、まだ作っていない。5メソッドでも試していない。

## 読み取れること

- **部品を減らさなくても、コストの規則を1つ変えるだけで、基本部品だけの合成が5メソッドとも通る。** 部品集合 U も、引数を `i` だけにする操作も要らない。setAt と insert は記録だけで正しくなり、append と popBack は境界の実演を足せば正しくなる。

- **基本部品だけで、5メソッドの穴はすべて表現でき、合成もできる。** 4メソッドは既定の予算で合成できる。insert は、部品集合 U と実演 A2 にすれば 30 s で合成でき、評価用入力で全件一致する。
- **insert の壁は時間ではない。穴の引数の数と、部品の数の掛け算である。** 再帰呼出しはすべての引数を渡すので、使わない引数が1つ増えるごとに、再帰の項のコストが1上がる。そのうえ、引数の欄ごとに、部品が作る項がすべて候補になる。引数5個のまま部品を絞っても、引数を `i` だけにしても、どちらでもレベル14（または10）に届く。実演を増やすと1候補あたりの値も増えるので、メモリ不足は早まる。
- 実演の不足は二次的な問題である。引数が少なければ、記録に1件（長さ6で i = 4）足すだけで insert は正しくなった。記録だけでは、添字 {0, 1, 2} の列挙に過適合する。
- `i` だけを残したのは、正解を知っている人の操作である。RefSyn が自動でできることを示した結果ではない。値の重複だけを落とす機械的な規則では足りなかった。
- U も、5メソッドの正しい式が使う部品の和集合として選んだ。つまり、ベンチマークの答えに合わせた選び方である。穴ごとの選択ではなく、5メソッドで共通にしている点だけが、引数を `i` だけにした場合より弱い。ただし、別のメソッド（たとえば値を数える、値を比べる）では、`zero`、`inc`、`equal` が必要になる。U で通ることは、U を事前に決めてよい理由にはならない。

## 限界

- A と A2 の反例、A2 の追加、引数を落とした診断、部品集合 U、条件 P のコストの規則は、どれも失敗を見てから選んだ。固定後の評価ではない。
- 条件 P は escher-ts の探索を変える（Escher のコストモデルからの変更）。規則は答えに依存しないが、5メソッドで試しただけである。ほかのメソッドで、再帰が安くなったために、実演に合うだけの誤った再帰式が出ないかは確かめていない。
- 条件 P の変更は、dist の複製に入れただけである。escher-ts の `src` と、そのテストには入れていない。
- 評価用入力は11-18と同じで、A の反例を選ぶ前から決まっていたわけではない。
- メモリの上限は 8 GB（node の既定より大きい RefSyn の既定値）。24 GB の計算機で、レベルごとの増え方（約10倍）からみて、上限を上げてもレベル14に届くとは考えにくい。試してはいない。

## 再実行

```sh
# eval/nth-only-recursion-measures の worktree で cargo build --example run_payload を済ませておく
export REFSYN_ROOT=<その worktree>   # external/escher-ts はこのリポジトリの submodule（4e7c4bc の dist）を指す
python3 run.py                                     # 結果1（R・A）
python3 add_demos.py && DEMOS=added2 BUDGETS=300000,600000 python3 run.py insert   # 結果1（A2）
ESCHER_TS_TIMEOUT_MS=600000 node --max-old-space-size=8192 probe-hole.mjs tasks/insert_1796183436_656969000_p80586_0.json insert_h2
DROP=arg,created0,hole0,hole1 ESCHER_TS_TIMEOUT_MS=600000 node probe-hole.mjs tasks/insert_1796183436_656969000_p80586_0.json insert_h2
KEEP=isNull,isZero,dec,nextOf,hasNext,valOf,hasVal ESCHER_TS_TIMEOUT_MS=600000 node --max-old-space-size=8192 probe-hole.mjs tasks/insert_1796183436_656969000_p80586_0.json insert_h2   # 結果3
TAG=U LIB_KEEP=isNull,isZero,dec python3 run.py    # 結果3（5メソッド）
python3 patch_passthrough.py <refsyn>/external/escher-ts <複製先>   # 結果4：worktree の external/escher-ts を複製先へのリンクに替える
TAG=P ESCHER_TS_FREE_PASSTHROUGH=1 python3 run.py   # 結果4（5メソッド）
```

`run_payload` は課題の JSON を実行時のカレントディレクトリの `target/escher/ts/` に書く。今回のものは `tasks/` に移した。
