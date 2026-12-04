// Checks that compare_with_reference.mjs also compares nodes that the call detaches: popBack
// candidates that pop correctly but then change the detached tail must be rejected on every input.
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-19-final-eval/detached-check.mjs
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const pop = 'let n = this; while (n.next.next !== null) n = n.next; const tail = n.next; n.next = null;';
const candidates = {
  correct: `popBack() { ${pop} }`,
  'detached tail val changed': `popBack() { ${pop} tail.val = 12345; }`,
  'detached tail next set to the receiver': `popBack() { ${pop} tail.next = this; }`,
};
for (const [name, composedMethod] of Object.entries(candidates)) {
  const r = JSON.parse(execFileSync('node', ['scripts/compare_with_reference.mjs'], { cwd: root, encoding: 'utf8',
    input: JSON.stringify({ reference: join(here, 'ref-popBack.mjs'), className: 'Node', method: 'popBack', helpers: [], composedMethod }) }));
  const detachedOnly = r.mismatches.filter((m) => m.case.startsWith('alone')).length;
  console.log(JSON.stringify({ candidate: name, agree: `${r.cases - r.mismatches.length}/${r.cases}`, alone_mismatches: detachedOnly }));
}
