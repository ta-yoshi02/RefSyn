// Development probe: the intended recursive hole terms for setAt and insert, built by hand on the
// tasks the pipeline produced from the recordings plus the added demonstrations. For each measure
// it reports whether the term reproduces every demonstration under the checked evaluator, the term's
// cost, and where AscendRec stops when searching with that measure (with the base components).
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../../../..');
const E = join(root, 'external/escher-ts/dist');
const { parseJsonSynthesisSpec, prepareJsonSynthesisJob } = await import(E + '/components/user-friendly-json.js');
const { recursiveImpl } = await import(E + '/components/component.js');
const { varTerm: v, componentTerm: c, ifTerm, showTerm } = await import(E + '/types/term.js');
const { equalTermValue, greaterThan } = await import(E + '/types/value.js');
const { AscendRecSynthesizer } = await import(E + '/synthesis/ascendrec/synthesizer.js');
const added = ['last_ptr', 'penultimateRef', 'nthNextRef', 'findByValueRef'];

const latest = (prefix) => {
  const dir = join(root, 'target/escher/ts');
  return join(dir, fs.readdirSync(dir).filter((f) => f.startsWith(prefix)).map((f) => [f, fs.statSync(join(dir, f)).mtimeMs]).sort((a, b) => b[1] - a[1])[0][0]);
};
const cost = (t) => (t.kind === 'var' ? 1 : t.kind === 'component' ? 1 + t.args.reduce((s, a) => s + cost(a), 0) : 1 + cost(t.condition) + cost(t.thenBranch) + cost(t.elseBranch));
const leaves = (t) => (t.kind === 'if' ? [t.condition, ...leaves(t.thenBranch), ...leaves(t.elseBranch)] : [t]);

const rows = [];
for (const [file, holes] of [[latest('setAt_'), ['setAt_h0']], [latest('insert_'), ['insert_h1', 'insert_h2']]]) {
  for (const task of JSON.parse(fs.readFileSync(file, 'utf8')).filter((t) => holes.includes(t.name))) {
    task.components = task.components.filter((x) => !added.includes(x.name));
    const job = prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(task)));
    const names = job.inputNames;
    const T = v('thisRef'), H = v('nodeHeap');
    const nextOf = (x) => c('nextOf', [x, H, v('nextHeap')]);
    const recArgs = names.map((n) => (n === 'thisRef' ? nextOf(T) : ['a', 'i'].includes(n) ? c('dec', [v(n)]) : v(n)));
    const base = task.name === 'insert_h1' ? nextOf(T) : T;
    const index = names.includes('a') ? 'a' : 'i';
    const body = ifTerm(c('isZero', [v(index)]), base, c(task.name, recArgs));
    const meta = task.refsynMeta;
    const inv = job.recursiveInvariantArgIndices;
    const recv = names.indexOf('thisRef'), heap = names.indexOf('nodeHeap');
    const sameInv = (a, b) => inv.every((k) => equalTermValue(a[k], b[k]));
    const count = (ref, h) => { const seen = new Set(), st = [ref.value]; while (st.length) { const n = st.pop(); if (n === -1 || seen.has(n)) continue; seen.add(n); const nx = h.elems[n].fields.next; if (nx?.tag === 'ref') st.push(nx.value); } return seen.size; };
    const scalarIdx = meta.explicitArgs.filter((a) => a.taskType === 'Int' || a.taskType === 'Bool').map((a) => names.indexOf(a.name));
    const measures = {
      '{next}': (a, b) => sameInv(a, b) && count(a[recv], a[heap]) < count(b[recv], b[heap]),
      'scalar-args': (a, b) => { if (!sameInv(a, b)) return false; let s = false; for (const k of scalarIdx) { if (greaterThan(a[k], b[k])) return false; s ||= greaterThan(b[k], a[k]); } return s; },
    };
    const sig = { name: job.functionName, argNames: names, inputTypes: job.inputTypes, returnType: job.returnType };
    const row = { hole: task.name, demos: job.examples.length, args: names, invariant: inv, term: showTerm(body), totalCost: cost(body), leafCosts: leaves(body).map(cost) };
    for (const [m, cmp] of Object.entries(measures)) {
      const impl = recursiveImpl(sig, job.env, cmp, body, { enforceDecreasingMeasure: true, invariantArgIndices: inv });
      const ok = job.examples.filter(([a, e]) => equalTermValue(impl.executeEfficient(a), e)).length;
      const searches = {};
      for (const timeoutMs of [2000, 30000]) {
        let diag; const t0 = Date.now();
        const res = new AscendRecSynthesizer({ maxCost: 20, timeoutMs, searchSizeFactor: 3, useReductionRules: true, onlyForwardSearch: false, argListCompare: cmp, recursiveInvariantArgIndices: inv, onDiagnostics: (d) => { diag = d; } })
          .synthesize(job.functionName, job.inputTypes, names, job.returnType, job.env, job.examples);
        searches[`${timeoutMs}ms`] = { status: diag?.status, levelsReached: diag?.levels?.length, ms: Date.now() - t0, found: res ? showTerm(res.program.body) : null };
      }
      row[m] = { demosReproduced: `${ok}/${job.examples.length}`, searches };
    }
    rows.push(row);
    console.log(JSON.stringify(row, null, 1));
  }
}
fs.writeFileSync(join(here, 'intended.json'), JSON.stringify(rows, null, 1));
