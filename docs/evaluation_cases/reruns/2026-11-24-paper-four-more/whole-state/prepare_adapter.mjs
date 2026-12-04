// ../../2026-11-24-whole-state-baseline-current/prepare_adapter.mjs と同じ手順で、作業ツリーのアダプター
// （runtime/refsyn-escher-adapter.mjs、C1 版）の写しをこのディレクトリに作る。escher-ts dist への import の
// 相対パスを書き換え、内部の関数を export する1行を末尾に足すだけで、それ以外は変えない。
// 元のファイルの sha256 を adapter_copy.sha256 に記録し、run_baseline.mjs は毎回それと照合する。
// 使い方（リポジトリのルートで）：node <this>
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const D = "docs/evaluation_cases/reruns/2026-11-24-paper-four-more/whole-state";
const original = readFileSync("runtime/refsyn-escher-adapter.mjs", "utf8");
const rewritten = original.replaceAll('"../external/escher-ts/dist/', '"../../../../../external/escher-ts/dist/');
const copy =
  rewritten +
  "\n// --- added by prepare_adapter.mjs (experiment copy) ---\n" +
  "export { synthesizeWithMeasures, withoutHeapEquality, reachableCountCompare, scalarArgsCompare, renameInvariantRecursiveArgs };\n";
writeFileSync(`${D}/adapter_copy.mjs`, copy);
const sha = createHash("sha256").update(original).digest("hex");
writeFileSync(`${D}/adapter_copy.sha256`, `${sha}  runtime/refsyn-escher-adapter.mjs\n`);
console.log(sha);
