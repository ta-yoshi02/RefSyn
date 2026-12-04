// 作業ツリーのアダプター（runtime/refsyn-escher-adapter.mjs、C1 版）の写しを、この実験の中に作る。
// 写しは escher-ts dist への import の相対パスを書き換え、内部の関数（synthesizeWithMeasures など）を
// export する1行を末尾に足しただけで、それ以外は1文字も変えない。全状態変換PBEの課題は MOLD の穴と
// 同じ探索の経路（prepareJsonSynthesisJob → withoutHeapEquality → synthesizeWithMeasures）で解く。
// 元のファイルの sha256 を adapter_copy.sha256 に記録し、実行スクリプトは毎回それと照合する。
// 使い方（リポジトリのルートで）：node <this>
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const D = "docs/evaluation_cases/reruns/2026-11-24-whole-state-baseline-current";
const original = readFileSync("runtime/refsyn-escher-adapter.mjs", "utf8");
const rewritten = original.replaceAll('"../external/escher-ts/dist/', '"../../../../external/escher-ts/dist/');
const copy =
  rewritten +
  "\n// --- added by prepare_adapter.mjs (experiment copy) ---\n" +
  "export { synthesizeWithMeasures, withoutHeapEquality, reachableCountCompare, scalarArgsCompare, renameInvariantRecursiveArgs };\n";
writeFileSync(`${D}/adapter_copy.mjs`, copy);
const sha = createHash("sha256").update(original).digest("hex");
writeFileSync(`${D}/adapter_copy.sha256`, `${sha}  runtime/refsyn-escher-adapter.mjs\n`);
console.log(sha);
