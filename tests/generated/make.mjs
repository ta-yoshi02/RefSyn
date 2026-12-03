// Writes the requests of tests/generated/: each is a request recorded from Kanon, copied unchanged,
// followed by demonstrations generated here (not recorded in Kanon). Usage: node tests/generated/make.mjs
//
// A generated demonstration gives the list before the call (values from the head) and the edits
// Kanon records for the reference behaviour: append adds a node holding x after the tail; popBack
// deletes the predecessor's edge to the tail. Its pre-state is written both as `precondGraph`
// (read by tests that rebuild the pre-state from it) and, when the base request has one, as a
// `validation` case.
import fs from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");

// Lengths and values of the generated demonstrations; values are positive and differ from the
// recorded ones.
const added = {
  append: [{ values: [61], args: [74] }],
  popBack: [{ values: [58, 33], args: [] }],
};

const outputs = [
  // Node { next, val }: the recordings checked by recorded_stage_tests.
  { from: "tests/recordings/{case}/request.json", to: "recordings/{case}/request.json", class: "Node", next: "next", val: "val" },
  // Obj { f, g }: the paper's evaluation payloads, used by whole_method_validation_tests.
  { from: "docs/evaluation_cases/{case}/mold_payload.json", to: "payloads/{case}.json", class: "Obj", next: "g", val: "f" },
];

function demonstration(method, { values, args }, n, format) {
  const label = `gen${n}`;
  const ids = values.map((_, i) => `${label}-o${i + 1}`);
  const nodes = [], edges = [], objects = [], literals = {};
  ids.forEach((id, i) => {
    const valueId = `${id}-${format.val}`;
    nodes.push({ id, label: format.class }, { id: valueId, label: String(values[i]), type: "number", isLiteral: true });
    edges.push({ from: id, to: valueId, label: format.val });
    if (i + 1 < ids.length) edges.push({ from: id, to: ids[i + 1], label: format.next });
    else literals[`${id}-${format.next}`] = null;
    literals[valueId] = values[i];
    objects.push({ id, className: format.class, fields: { [format.next]: i + 1 < ids.length ? { ref: ids[i + 1] } : null, [format.val]: values[i] } });
  });
  const tail = ids[ids.length - 1];
  const operations = method === "append"
    ? [
        { editType: "addNode", id: `__${label}t1`, label: format.class, isLiteral: false },
        { editType: "addNode", id: `__${label}t2`, label: String(args[0]), isLiteral: true, type: "number" },
        { editType: "addEdge", from: `__${label}t1`, to: `__${label}t2`, label: format.val },
        { editType: "addEdge", from: tail, to: `__${label}t1`, label: format.next },
      ]
    : [{ editType: "deleteEdge", from: ids[ids.length - 2], to: tail, label: format.next }];
  const typed = method === "append"
    ? { argumentTypes: ["Int"], argumentNames: ["arg0"], methodParamNames: ["x"] }
    : {};
  const call = {
    callLabel: label, contextSensitiveID: "generated", receiverObject: ids[0], methodName: method,
    operations, arguments: args, ...typed, receiverClassName: format.class,
    precondGraph: { nodes, edges }, actualGraph: { nodes, edges }, idMapping: {},
  };
  const validationCase = { callLabel: label, contextSensitiveID: "generated", objects, values: literals, arguments: args };
  return { call, validationCase };
}

for (const [method, demos] of Object.entries(added)) {
  for (const format of outputs) {
    const request = JSON.parse(fs.readFileSync(join(root, format.from.replace("{case}", method)), "utf8"));
    demos.forEach((demo, k) => {
      const { call, validationCase } = demonstration(method, demo, k + 1, format);
      request.method_calls.push(call);
      request.validation?.cases.push(validationCase);
    });
    const to = join(here, format.to.replace("{case}", method));
    fs.mkdirSync(dirname(to), { recursive: true });
    fs.writeFileSync(to, `${JSON.stringify(request, null, 1)}\n`);
    console.log(format.to.replace("{case}", method), `${request.method_calls.length - demos.length} recorded + ${demos.length} generated`);
  }
}
