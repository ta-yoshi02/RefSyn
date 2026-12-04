// PLAN.md: conditions O (original requests) and D (designed demonstrations), three syntheses each with
// run_payload, then each distinct adopted method compared with the reference on inputs.mjs.
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-19-pointer-structures/run.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classNameOf } from './inputs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const sha = (p) => createHash('sha256').update(fs.readFileSync(join(root, p))).digest('hex');
const dist = execFileSync('sh', ['-c', 'cd external/escher-ts && find dist -type f -print0 | sort -z | xargs -0 shasum -a 256'], { cwd: root, encoding: 'utf8' });
const before = JSON.parse(fs.readFileSync(join(here, 'state-before-run.json'), 'utf8'));
const pinned = {
  run_payload_unchanged: sha('target/debug/examples/run_payload') === before.run_payload_sha256,
  adapter_unchanged: sha('runtime/refsyn-escher-adapter.mjs') === before.adapter_sha256,
  escher_dist_all_files_unchanged: dist === fs.readFileSync(join(here, '../2026-11-19-restructuring-eval/escher-ts-dist.sha256'), 'utf8'),
};
if (!Object.values(pinned).every(Boolean)) { console.log(JSON.stringify(pinned)); throw new Error('the pinned state does not hold; not running'); }

const childEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ESCHER|REFSYN)_/.test(k)));
const classify = (r) => {
  const c = { cases: r.cases, match: r.cases - r.mismatches.length, mismatch: 0, exception: 0, timeout: 0, mismatch_cases: [] };
  for (const m of r.mismatches) {
    const a = m.actual?.outcome ?? {}, e = m.expected?.outcome ?? {};
    c['timedOut' in a ? 'timeout' : ('threw' in a && !('threw' in e)) ? 'exception' : 'mismatch'] += 1;
    c.mismatch_cases.push(m.case);
  }
  return c;
};
const conditions = { O: (t) => join(here, '../2026-11-19-beyond-paper-five/requests', `${t}.json`), D: (t) => join(here, 'requests', `${t}.json`) };
const results = { pinned, runs: {} };
fs.mkdirSync(join(here, 'responses'), { recursive: true });
for (const [cond, requestOf] of Object.entries(conditions)) {
  for (const task of ['dllPushBack', 'addLeftmost', 'addRightmost']) {
    const runs = [];
    const evaluated = new Map();
    for (let rep = 1; rep <= 3; rep += 1) {
      const started = Date.now();
      const p = spawnSync(join(root, 'target/debug/examples/run_payload'), [requestOf(task)], { cwd: root, env: childEnv, encoding: 'utf8', maxBuffer: 1 << 26 });
      const seconds = (Date.now() - started) / 1000;
      const m = /HTTP (\d+)[^\n]*\n(\{.*)/s.exec(p.stdout);
      const response = m ? JSON.parse(m[2]) : {};
      fs.writeFileSync(join(here, 'responses', `${cond}-${task}-${rep}.json`), JSON.stringify(response, null, 1));
      const row = { rep, seconds, http: m ? Number(m[1]) : null, validation: response.validation?.status ?? null,
        holes: (response.escher_results ?? []).map((e) => ({ name: e.name, success: e.success, term: (e.rendered ?? '').split('=\n').pop().trim() || null, error: e.error ?? null })) };
      if (response.validation?.status === 'passed') {
        const key = JSON.stringify([response.code, response.composed_method_code]);
        if (!evaluated.has(key)) {
          evaluated.set(key, classify(JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28,
            input: JSON.stringify({ reference: join(here, `ref-${task}.mjs`), className: classNameOf(task), method: task, helpers: response.code, composedMethod: response.composed_method_code }) }))));
        }
        row.code_key = [...evaluated.keys()].indexOf(key);
        row.evaluation = evaluated.get(key);
      }
      runs.push(row);
      const e = row.evaluation;
      console.log(cond, task, rep, JSON.stringify({ seconds, validation: row.validation, code: row.code_key, result: e && `${e.match}/${e.cases} (mismatch ${e.mismatch}, exception ${e.exception}, timeout ${e.timeout})` }));
    }
    results.runs[`${cond}-${task}`] = { distinct_codes: evaluated.size, runs: runs.map(({ evaluation, ...r }) => ({ ...r, evaluation: evaluation && { ...evaluation, mismatch_cases: evaluation.mismatch_cases.slice(0, 50) } })) };
  }
}
fs.writeFileSync(join(here, 'results.json'), JSON.stringify(results, null, 1));
