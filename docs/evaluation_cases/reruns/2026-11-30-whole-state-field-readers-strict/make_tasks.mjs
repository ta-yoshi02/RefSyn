// ../2026-11-29-whole-state-field-readers/make_tasks.mjs の写しに、strictFieldAccess: true を加えたもの。
// 全状態変換PBEの課題に、MOLD の穴と同じフィールド読取り部品を与え、構成子・射影の部品を外す。
// 元の課題は 2026-11-24 の2つの記録のもの（論文の5メソッド：../2026-11-24-whole-state-baseline-current/、
// 追加の4メソッド：../2026-11-24-paper-four-more/whole-state/）。変えるのは次の2つの設定だけ（PREREGISTRATION.md）。
//   autoClassFieldComponents: true  … escher-ts がクラス Obj のフィールド f・g から fOf・hasF・gOf・hasG を作る
//                                     （MOLD の穴の nextOf・hasNext などと同じ生成器、同じ3引数）。
//   exposeClassComponents: false    … escher-ts が自動で足していた new_Obj・Obj_f・Obj_g を外す（MOLD の穴にはない）。
//   strictFieldAccess: true         … フィールド読取り部品の範囲外・null の読取りを評価エラーにする（MOLD の穴の課題と同じ。
//                                     RefSyn の pbe_problem.rs が MOLD の課題に指定している値）。
// 入出力例・ほかの部品・再帰の設定（refsynMeta、recursiveInvariantArgNames）は元のまま。
// 出力：tasks.json（変種 W）、tasks_rec.json（変種 WR）。使い方（リポジトリのルートで）：node <this>
import { readFileSync, writeFileSync } from "node:fs";

const R = "docs/evaluation_cases/reruns";
const D = `${R}/2026-11-30-whole-state-field-readers-strict`;
const SRC = [`${R}/2026-11-24-whole-state-baseline-current`, `${R}/2026-11-24-paper-four-more/whole-state`];
const mod = (t) => ({ ...t, autoClassFieldComponents: true, exposeClassComponents: false, strictFieldAccess: true });
for (const file of ["tasks.json", "tasks_rec.json"]) {
  const tasks = SRC.flatMap((dir) => JSON.parse(readFileSync(`${dir}/${file}`, "utf8"))).map(mod);
  writeFileSync(`${D}/${file}`, JSON.stringify(tasks, null, 1));
  console.log(`${file}: ${tasks.map((t) => t.name).join(", ")}`);
}
