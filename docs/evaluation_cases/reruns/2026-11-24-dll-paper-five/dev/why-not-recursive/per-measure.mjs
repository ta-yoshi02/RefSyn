// Development probe: runs one escher-ts task (from dump-runner.mjs) with the working-tree adapter's
// own code, but reports the result of every recursion measure instead of only the cheapest.
// The adapter is copied to a temporary module with one added log line; the repository file is not changed.
// Usage: node per-measure.mjs <tasks.json> <taskName> [timeoutMs]
import fs from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
let src = fs.readFileSync(join(root, 'runtime/refsyn-escher-adapter.mjs'), 'utf8');
src = src.replaceAll('"../external/escher-ts/', `"${join(root, 'external/escher-ts')}/`);
const anchor = '    if (result === null) {\n      continue;\n    }\n    const body = renameInvariantRecursiveArgs';
if (!src.includes(anchor)) throw new Error('anchor not found');
src = src.replace(anchor, '    globalThis.__measureLog?.(measure, result);\n' + anchor);
const tmp = join(fs.mkdtempSync(join(os.tmpdir(), 'probe-')), 'adapter.mjs');
fs.writeFileSync(tmp, src);
const { runRefsynTasks } = await import(pathToFileURL(tmp).href);
const { showTerm } = await import(pathToFileURL(join(root, 'external/escher-ts/dist/types/term.js')).href);
const [file, name, timeoutMs] = process.argv.slice(2);
const task = JSON.parse(fs.readFileSync(file, 'utf8')).find((t) => t.name === name);
const log = [];
globalThis.__measureLog = (measure, result) => log.push({ measure, cost: result?.program.cost ?? null, depth: result?.program.depth ?? null, term: result ? showTerm(result.program.body).replace(/@\w+Heap, /g, '').replace(/, @\w+Heap/g, '') : null });
const t0 = Date.now();
const [out] = runRefsynTasks([task], timeoutMs ? { timeoutMs: Number(timeoutMs) } : {});
console.log(JSON.stringify({ task: name, timeoutMs: timeoutMs ?? 'default', ms: Date.now() - t0, perMeasure: log, chosen: out.rendered?.split('=\n')[1]?.trim().replace(/@\w+Heap, /g, '').replace(/, @\w+Heap/g, '') }, null, 1));
