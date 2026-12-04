// 全状態変換PBEの課題を、論文の比較手法の課題（../2026-10-30-baseline-recheck/tasks_list.json、
// 2026-10-30-followthrough で10回測定したもの）から作る。
//
// 変更は次の3点だけ（PREREGISTRATION.md）。
// 1. 走査部品を現在の MOLD と同じ `nthNextRef` だけにする（`last_ptr`・`penultimateRef` を除く。
//    `findByValueRef` は元の課題にもない）。`nthNextRef` は参照ヒープ用に型を合わせた JS 移植のまま。
// 2. 状態の符号化を ../2026-11-04-environment-audit/make_field_tasks.mjs と同じ形にそろえる
//    （クラスの f を Ref[Int] とし、nodeHeap の各オブジェクトに { f: 自分の位置, g: gHeap の値 } を持たせる）。
//    insert の課題では nodeHeap のオブジェクトが空だったため、再帰の尺度（g をたどって到達できる数）が測れない。
//    フィールド読取り部品は与えないので、変種 W の探索空間には影響しない（nodeHeap を読む部品は長さだけを使う）。
// 3. 成否判定に使う課題だけを残す：各メソッドの Pair 課題と、prepend の返り値課題。
//    値フィールド列・参照フィールド列を個別に解く補助課題は論文でも成否判定に使っていないので除く。
//
// 出力：tasks.json（変種 W：再帰なし）と tasks_rec.json（変種 WR：MOLD の穴と同じ再帰の尺度を使うための
// refsynMeta と、ヒープ引数を不変とする recursiveInvariantArgNames を付けたもの）。
// 使い方（リポジトリのルートで）：node <this>
import { readFileSync, writeFileSync } from "node:fs";

const D = "docs/evaluation_cases/reruns/2026-11-24-whole-state-baseline-current";
const src = JSON.parse(readFileSync("docs/evaluation_cases/reruns/2026-10-30-baseline-recheck/tasks_list.json", "utf8"));
const keep = new Set(["setAt-fixed-env-pair", "append-fixed-env-pair", "prepend-fixed-env-pair", "prepend-fixed-returnRef", "insert-fixed-env-pair", "popBack-fixed-env-pair"]);
const removed = new Set(["last_ptr", "penultimateRef", "findByValueRef"]);

const align = (t) => {
  const iNode = t.signature.inputNames.indexOf("nodeHeap");
  const iG = t.signature.inputNames.indexOf("gHeap");
  const examples = t.examples.map(([args, out]) => {
    const a = [...args];
    a[iNode] = a[iNode].map((_o, i) => ({ object: { className: "Obj", fields: { f: { ref: i }, g: a[iG][i] } } }));
    return [a, out];
  });
  return { ...t, classes: [{ name: "Obj", fields: { f: "Ref[Int]", g: "Ref[Object[Obj]]" } }], examples };
};

const tasks = src
  .filter((t) => keep.has(t.name))
  .map((t) => ({ ...align(t), components: t.components.filter((c) => !removed.has(c.name)) }));

const rec = tasks.map((t) => {
  const explicit = t.signature.inputNames.filter((n) => /^arg\d+$/.test(n));
  return {
    ...t,
    signature: { ...t.signature, recursiveInvariantArgNames: ["nodeHeap", "fHeap", "gHeap"] },
    refsynMeta: {
      thisRefName: "thisRef",
      classHeapName: "nodeHeap",
      valueFields: ["f"],
      pointerFields: ["g"],
      boolFields: [],
      explicitArgs: explicit.map((name) => ({ name, taskType: t.signature.inputTypes[t.signature.inputNames.indexOf(name)] })),
    },
  };
});

writeFileSync(`${D}/tasks.json`, JSON.stringify(tasks, null, 1));
writeFileSync(`${D}/tasks_rec.json`, JSON.stringify(rec, null, 1));
console.log(tasks.map((t) => `${t.name}: ${t.examples.length} examples; ${t.components.map((c) => c.name).join(", ")}`).join("\n"));
