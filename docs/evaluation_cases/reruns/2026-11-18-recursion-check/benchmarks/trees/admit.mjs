// Dev probe (not preregistered): does each check admit the recursive calls the intended program makes?
// Independent of search. For every node x in a tree, the intended program calls itself on x.f for f in DIRS[task].
// A check admits the step if cmp(calleeArgs, callerArgs) is true. Counts over all non-null steps.
import { pathToFileURL } from 'node:url';
const R = '/Users/taku/workspace/kenkyu/proj-ref/refsyn';
const E = R + '/external/escher-ts/dist';
const { anyArgSmaller } = await import(E + '/components/component.js');
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DIRS = { 'rootRef/depth': ['parent'], leftmostRef: ['left'], rightmostRef: ['right'], 'treeSize/treeSum/containsValue': ['left', 'right'] };
const FIELDS = ['left', 'right', 'parent'];
const subsets = (xs) => { const o = []; for (let m = 1; m < 1 << xs.length; m += 1) o.push(xs.filter((_, i) => m & (1 << i))); return o; };
const reach = (t, x, S) => { const seen = new Set(), st = [x]; while (st.length) { const n = st.pop(); if (n < 0 || seen.has(n)) continue; seen.add(n); for (const f of S) st.push(t[n][f]); } return seen.size; };
// Same random trees as run.mjs (seed 20261121), re-generated here: shape kinds left chain / right chain / random, random ids.
const rand = rng(20261121);
const trees = [];
for (let k = 0; k < 300; k += 1) {
  const L = 1 + Math.floor(rand() * 12), kind = Math.floor(rand() * 3), shape = [[-1]];
  for (let i = 1; i < L; i += 1) {
    if (kind === 0) shape.push([i - 1, 'left']); else if (kind === 1) shape.push([i - 1, 'right']);
    else for (;;) { const p = Math.floor(rand() * i); const side = rand() < 0.5 ? 'left' : 'right'; if (!shape.some(([q, s], j) => j > 0 && q === p && s === side)) { shape.push([p, side]); break; } }
  }
  const perm = Array.from({ length: L }, (_, i) => i);
  for (let i = L - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const t = shape.map(() => ({ left: -1, right: -1, parent: -1 }));
  shape.forEach(([p, side], i) => { if (p >= 0) { t[perm[i]].parent = perm[p]; t[perm[p]][side] = perm[i]; } });
  trees.push(t);
  // consume the same draws as run.mjs (values, this, target) is not needed: admissibility does not depend on them.
  break_: for (let i = 0; i < L; i += 1) rand();
  rand(); rand();
}
const ref = (v) => ({ tag: 'ref', value: v });
for (const [task, dirs] of Object.entries(DIRS)) {
  const steps = [];
  for (const t of trees) for (let x = 0; x < t.length; x += 1) for (const f of dirs) if (t[x][f] >= 0) steps.push([t, x, t[x][f]]);
  const row = { task, steps: steps.length };
  for (const S of subsets(FIELDS)) row[`{${S.join(',')}}`] = steps.filter(([t, x, y]) => reach(t, y, S) < reach(t, x, S)).length;
  row.id = steps.filter(([, x, y]) => anyArgSmaller([ref(y)], [ref(x)])).length;
  row.path = steps.length;
  console.log(JSON.stringify(row));
}
