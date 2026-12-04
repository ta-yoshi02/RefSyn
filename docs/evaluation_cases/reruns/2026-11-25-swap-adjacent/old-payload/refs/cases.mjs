// Held-out inputs of ../../programs.mjs (swapAdjacent) for the old payload's class: Obj with `f` (val)
// and `g` (next), method swapAd. Same lengths, layouts, values and precondition (0 <= i <= length - 2).
import { allHeldOutCases } from '../../programs.mjs';
export const classSource = 'class Obj {\n  constructor() { this.f = undefined; this.g = null; }\n  swapAd(i) { let a = this; for (let k = 0; k < i; k += 1) a = a.g; const b = a.g; const t = a.f; a.f = b.f; b.f = t; }\n}';
// Build with a Node-like shim, then copy the structure into Obj objects.
class Shim { constructor() { this.next = null; } }
const convert = (c) => ({
  name: c.name, valid: c.valid,
  build({ Obj }) {
    const { receiver, args, roots } = c.build({ Node: Shim });
    const map = new Map();
    const conv = (n) => { if (n === null) return null; if (map.has(n)) return map.get(n); const o = new Obj(); map.set(n, o); o.f = n.val; o.g = conv(n.next); return o; };
    return { receiver: conv(receiver), args, roots: Object.fromEntries(Object.entries(roots).map(([k, v]) => [k, conv(v)])) };
  },
});
export const all = allHeldOutCases('swapAdjacent').map(convert);
