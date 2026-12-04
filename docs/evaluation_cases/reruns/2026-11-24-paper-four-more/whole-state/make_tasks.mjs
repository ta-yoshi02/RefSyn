// 全状態変換PBEの課題を、実験 A と同じ実演（../requests/main/<method>.json）から作る。
// 符号化・部品・型は ../../2026-11-24-whole-state-baseline-current/ の tasks.json / tasks_rec.json と同じ
// （そこから Pair 課題の部品一覧と返り値課題の部品一覧をそのまま写す）。
//   入力：thisRef、nodeHeap（各オブジェクトは { f: 自分の位置, g: gHeap の値 }）、fHeap（val の列）、
//         gHeap（next の列、null は {ref:-1}）、arg0（Int、concat では Ref[Object[Obj]]）
//   出力：Pair[List[Int], List[Ref[Object[Obj]]]]（呼出し後の fHeap・gHeap）
//   popFront の返り値は別の課題（Ref[Object[Obj]]、pairHeap なしの部品一覧）。
// ヒープのオブジェクトの順は、要求の validation case の objects の順（Kanon と同じ：受け手から到達できるもの、
// 引数、その他）。事後状態は参照実装（../programs.mjs）を事前状態に対して実行して得る。
// 出力：tasks.json（変種 W、再帰なし）と tasks_rec.json（変種 WR、refsynMeta と不変のヒープ引数）。
// 使い方（リポジトリのルートで）：node <this>
import { readFileSync, writeFileSync } from "node:fs";
import { classSource, methods } from "../programs.mjs";

const D = "docs/evaluation_cases/reruns/2026-11-24-paper-four-more/whole-state";
const base = JSON.parse(readFileSync("docs/evaluation_cases/reruns/2026-11-24-whole-state-baseline-current/tasks.json", "utf8"));
const pairTemplate = base.find((t) => t.name === "append-fixed-env-pair");
const returnTemplate = base.find((t) => t.name === "prepend-fixed-returnRef");
const R = "Ref[Object[Obj]]";

const examplesOf = (name) => {
  const request = JSON.parse(readFileSync(`docs/evaluation_cases/reruns/2026-11-24-paper-four-more/requests/main/${name}.json`, "utf8"));
  const Node = new Function(`${classSource(name)}\nreturn Node;`)();
  const pair = [], ret = [];
  request.validation.cases.forEach((c, k) => {
    const call = request.method_calls[k];
    const index = new Map(c.objects.map((o, i) => [o.id, i]));
    const nodes = c.objects.map((o) => { const n = new Node(); n.val = o.fields.val; return n; });
    c.objects.forEach((o, i) => { nodes[i].next = o.fields.next === null ? null : nodes[index.get(o.fields.next.ref)]; });
    const enc = (n) => ({ ref: n === null ? -1 : nodes.indexOf(n) });
    const fHeap = nodes.map((n) => n.val), gHeap = nodes.map((n) => enc(n.next));
    const nodeHeap = nodes.map((_, i) => ({ object: { className: "Obj", fields: { f: { ref: i }, g: gHeap[i] } } }));
    const args = c.arguments.map((a) => (a !== null && typeof a === "object" ? nodes[index.get(a.ref)] : a));
    const input = [{ ref: index.get(call.receiverObject) }, nodeHeap, fHeap, gHeap, ...args.map((a) => (a !== null && typeof a === "object" ? enc(a) : a))];
    const returned = nodes[index.get(call.receiverObject)][name](...args);
    pair.push([input, { pair: [nodes.map((n) => n.val), nodes.map((n) => enc(n.next))] }]);
    ret.push([input, returned === undefined ? null : enc(returned)]);
  });
  return { pair, ret };
};

const signature = (name, returnType) => ({
  inputNames: ["thisRef", "nodeHeap", "fHeap", "gHeap", ...methods[name].params.map((_, i) => `arg${i}`)],
  inputTypes: [R, "List[Object[Obj]]", "List[Int]", "List[Ref[Object[Obj]]]", ...methods[name].argKinds.map((k) => (k === "Ref" ? R : "Int"))],
  returnType,
});

const tasks = [];
for (const name of Object.keys(methods)) {
  const { pair, ret } = examplesOf(name);
  tasks.push({ name: `${name}-env-pair`, category: "classes", classes: pairTemplate.classes, signature: signature(name, pairTemplate.signature.returnType),
    evaluationMethod: name, components: pairTemplate.components, examples: pair });
  if (name === "popFront") {
    tasks.push({ name: `${name}-returnRef`, category: "classes", classes: returnTemplate.classes, signature: signature(name, R),
      evaluationMethod: name, components: returnTemplate.components, examples: ret });
  }
}

const rec = tasks.map((t) => {
  const explicit = t.signature.inputNames.filter((n) => /^arg\d+$/.test(n));
  return {
    ...t,
    signature: { ...t.signature, recursiveInvariantArgNames: ["nodeHeap", "fHeap", "gHeap"] },
    refsynMeta: {
      thisRefName: "thisRef", classHeapName: "nodeHeap", valueFields: ["f"], pointerFields: ["g"], boolFields: [],
      explicitArgs: explicit.map((name) => ({ name, taskType: t.signature.inputTypes[t.signature.inputNames.indexOf(name)] })),
    },
  };
});

writeFileSync(`${D}/tasks.json`, JSON.stringify(tasks, null, 1));
writeFileSync(`${D}/tasks_rec.json`, JSON.stringify(rec, null, 1));
console.log(tasks.map((t) => `${t.name}: ${t.examples.length} examples; ${t.components.map((c) => c.name).join(", ")}`).join("\n"));
