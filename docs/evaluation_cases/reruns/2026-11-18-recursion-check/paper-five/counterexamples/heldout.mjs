// Held-out inputs, kept apart from the 15 recorded reference inputs (which were used to choose the
// added demonstrations). Usage: REFERENCE=<method> imports that recording's reference class source.
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const method = process.env.REFERENCE;
const { classSource: source } = await import(pathToFileURL(join(root, 'tests/recordings', method, 'reference.mjs')).href);
export const classSource = source;
const values = (length, k) => Array.from({ length }, (_, i) => [5, -13, 0, 71, 5, -2, 60, 0, 19, -40, 8, 33][(i * 7 + k) % 12]);
const argLists = (length, k) => ({
  setAt: Array.from({ length }, (_, a) => [a, -100 - k]),
  insert: Array.from({ length }, (_, i) => [i, 200 + k]),
  append: [[k % 5 === 0 ? 0 : 300 + k]],
  prepend: [[k % 5 === 0 ? 0 : 400 + k]],
  popBack: [[]],
})[method];
export const cases = [];
for (const length of [1, 2, 3, 4, 6, 7, 9, 12].filter((n) => method !== 'popBack' || n >= 2)) {
  for (const layout of ['head', 'interior', 'shared']) {
    for (const args of argLists(length, cases.length)) {
      const k = cases.length;
      cases.push({
        name: `${layout}, length ${length}, args ${JSON.stringify(args)}`,
        build({ Node }) {
          const node = (val, next = null) => { const n = new Node(); n.val = val; n.next = next; return n; };
          const head = values(length, k).reduceRight((next, val) => node(val, next), null);
          const middle = Array.from({ length: Math.floor(length / 2) }).reduce((n) => n.next, head);
          const roots = { receiver: head, alias: head, middle };
          if (layout === 'interior') roots.outer = node(7, node(8, head));
          if (layout === 'shared') Object.assign(roots, { branch: node(77, middle), detached: node(-5, node(6)) });
          return { receiver: head, args, roots };
        },
      });
    }
  }
}
