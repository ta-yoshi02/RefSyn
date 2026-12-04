// Acceptance probe (no search): hand-built terms in the real hole signatures that RefSyn sent
// (probes/tasks/<name>.json, captured from run_payload). For each term it reports
//  (1) escher-ts: whether the term, evaluated with each recursion measure the adapter tries, gives
//      the hole's output on every demonstration (a refused recursive call gives the error value);
//  (2) translation: whether compileRefsynMethod accepts it;
//  (3) JS: on further inputs, whether the translated helper returns the intended object or throws.
// The measure comparisons are copies of reachableCountCompare / scalarArgsCompare in
// runtime/refsyn-escher-adapter.mjs (not exported); the JS check is the adapter's own code.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const R = join(here, '../../../../..');
const { compileRefsynMethod, SCALAR_ARGS } = await import(join(R, 'runtime/refsyn-escher-adapter.mjs'));
const { parseJsonSynthesisSpec, prepareJsonSynthesisJob } = await import(join(R, 'external/escher-ts/dist/components/user-friendly-json.js'));
const { recursiveImpl } = await import(join(R, 'external/escher-ts/dist/components/component.js'));
const { equalTermValue, greaterThan } = await import(join(R, 'external/escher-ts/dist/types/value.js'));

const v = (name) => ({ kind: 'var', name });
const c = (name, ...args) => ({ kind: 'component', name, args });
const iff = (condition, thenBranch, elseBranch) => ({ kind: 'if', condition, thenBranch, elseBranch });

const reach = (receiverIndex, heapIndex, invariant, fields) => {
  const count = (ref, heap) => {
    if (ref?.tag !== 'ref' || heap?.tag !== 'list') return null;
    const seen = new Set(), stack = [ref.value];
    while (stack.length) {
      const id = stack.pop();
      if (id === -1 || seen.has(id)) continue;
      const o = heap.elems[id];
      if (id < 0 || o?.tag !== 'object') return null;
      seen.add(id);
      for (const f of fields) if (o.fields[f]?.tag === 'ref') stack.push(o.fields[f].value);
    }
    return seen.size;
  };
  return (callee, caller) => invariant.every((i) => equalTermValue(callee[i], caller[i]))
    && count(callee[receiverIndex], callee[heapIndex]) !== null && count(callee[receiverIndex], callee[heapIndex]) < count(caller[receiverIndex], caller[heapIndex]);
};
const scalar = (indices, invariant) => (callee, caller) => {
  if (!invariant.every((i) => equalTermValue(callee[i], caller[i]))) return false;
  let shrinks = false;
  for (const i of indices) { if (greaterThan(callee[i], caller[i])) return false; shrinks ||= greaterThan(caller[i], callee[i]); }
  return shrinks;
};

const load = (name, index) => {
  const spec = JSON.parse(fs.readFileSync(join(here, 'tasks', `${name}.json`), 'utf8'))[index];
  const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(spec)));
  return { spec, job };
};

const measuresOf = ({ spec, job }) => {
  const meta = spec.refsynMeta, inv = job.recursiveInvariantArgIndices;
  const out = [];
  const r = job.inputNames.indexOf(meta.thisRefName), h = job.inputNames.indexOf(meta.classHeapName);
  out.push({ measure: meta.pointerFields, compare: reach(r, h, inv, meta.pointerFields) });
  const ints = meta.explicitArgs.filter((a) => a.taskType === 'Int' || a.taskType === 'Bool').map((a) => job.inputNames.indexOf(a.name));
  if (ints.length) out.push({ measure: SCALAR_ARGS, compare: scalar(ints, inv) });
  return out;
};

const onDemos = (task, body, compare) => {
  const { job } = task;
  const signature = { name: job.functionName, argNames: job.inputNames, inputTypes: job.inputTypes, returnType: job.returnType };
  const impl = recursiveImpl(signature, job.env, compare, body, { enforceDecreasingMeasure: true, invariantArgIndices: job.recursiveInvariantArgIndices });
  return job.examples.map(([args, expected]) => {
    const got = impl.executeEfficient(args);
    return equalTermValue(got, expected) ? 'ok' : got?.tag === 'error' ? 'error' : 'wrong';
  });
};

const install = (Cls, code) => {
  const methods = new Function('"use strict"; return ({' + code + '});')();
  for (const [key, value] of Object.entries(methods)) Cls.prototype[key] = value;
  return Object.keys(methods)[0];
};

export const check = ({ task, label, body, jsInputs, Cls }) => {
  const rows = [];
  for (const { measure, compare } of measuresOf(task)) {
    const row = { term: label, measure: Array.isArray(measure) ? `{${measure.join(',')}}` : measure, demos: onDemos(task, body, compare).join(' ') };
    let code;
    try { code = compileRefsynMethod(task.spec, task.job, body, measure); row.translation = 'ok'; } catch (e) { row.translation = e.message; rows.push(row); continue; }
    const method = install(Cls, code);
    const outcomes = jsInputs.map(({ name, run }) => {
      try { return run(method) ? 'ok' : `${name}: wrong`; } catch (e) { return `${name}: ${e.constructor.name}`; }
    });
    const bad = outcomes.filter((o) => o !== 'ok');
    row.js = `${outcomes.length - bad.length}/${outcomes.length}` + (bad.length ? ` (${bad.join('; ')})` : '');
    rows.push(row);
  }
  return rows;
};
export { v, c, iff, load };

