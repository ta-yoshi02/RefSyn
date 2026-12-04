import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const engineRoot = resolve(process.argv[2] ?? 'external/escher-ts');
const load = (path) => import(pathToFileURL(resolve(engineRoot, 'dist', path)).href);
const { AscendRecSynthesizer } = await load('synthesis/ascendrec/synthesizer.js');
const { prepareJsonSynthesisJob, parseJsonSynthesisSpec } = await load('components/user-friendly-json.js');
const { showTerm } = await load('types/term.js');
const { anyArgSmaller } = await load('components/component.js');
const here = dirname(fileURLToPath(import.meta.url));
const files = process.argv.slice(3);
if (files.length === 0) files.push(resolve(here, 'original.json'), resolve(here, 'renumbered.json'));
const config = {
  maxCost: 24, timeoutMs: 10000, searchSizeFactor: 3,
  goalSearchStrategy: 'then-first', deleteAllErr: true,
  enforceDecreasingMeasure: true, useReductionRules: true,
  onlyForwardSearch: false, recursiveInvariantArgIndices: [],
};
console.log(JSON.stringify({ engineRoot, node: process.version, config, argListCompare: 'anyArgSmaller' }));
for (const file of files) {
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(readFileSync(file, 'utf8')));
  const started = performance.now();
  const result = new AscendRecSynthesizer({ ...config, argListCompare: anyArgSmaller }).synthesize(
    job.functionName, job.inputTypes, job.inputNames, job.returnType, job.env, job.examples,
  );
  console.log(JSON.stringify({ file: resolve(file), success: result !== null,
    elapsedMs: Math.round(performance.now() - started), cost: result?.program.cost ?? null,
    depth: result?.program.depth ?? null, program: result ? showTerm(result.program.body) : null }, null, 2));
}
