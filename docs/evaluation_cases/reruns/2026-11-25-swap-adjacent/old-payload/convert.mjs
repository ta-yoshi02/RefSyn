// Mechanical conversion of the 2026-09-09 payload (payload-original.json) for the current run_payload:
// the demonstrations (method_calls, vis_graph) are copied unchanged; only a `validation` section
// (version 3) is added, built from each call's precondGraph, because the current whole-method
// validation needs the class source and the pre-states. The class is the one of the old validate.mjs
// (Obj, `f` undefined and `g` null initially) with an empty swapAd(i).
// Usage (this directory): node convert.mjs > payload-converted.json
import fs from 'node:fs';
const p = JSON.parse(fs.readFileSync(new URL('./payload-original.json', import.meta.url), 'utf8'));
const source = 'class Obj {\n    constructor() {\n        this.f = undefined;\n        this.g = null;\n    }\n\n    swapAd(i) {\n    }\n}';
const cases = p.method_calls.map((call) => {
  const g = call.precondGraph;
  const objs = g.nodes.filter((n) => n.label === 'Obj');
  const lit = Object.fromEntries(g.nodes.filter((n) => n.isLiteral).map((n) => [n.id, Number(n.label)]));
  const objects = objs.map((o) => {
    const fields = { f: null, g: null };
    for (const e of g.edges.filter((e) => e.from === o.id)) {
      if (e.label === 'f') fields.f = lit[e.to];
      if (e.label === 'g') fields.g = { ref: e.to };
    }
    return { id: o.id, className: 'Obj', fields };
  });
  const values = Object.fromEntries(objects.map((o) => [`${o.id}-f`, o.fields.f]));
  return { callLabel: call.callLabel, contextSensitiveID: call.contextSensitiveID, objects, values, arguments: call.arguments };
});
p.validation = { version: 3, classes: [{ name: 'Obj', source, instance: { g: null, f: { undefined: true } } }], cases };
process.stdout.write(JSON.stringify(p, null, 1));
