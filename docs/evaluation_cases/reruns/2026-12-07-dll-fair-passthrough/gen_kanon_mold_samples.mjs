// Mechanically generates:
//   1. Kanon/examples/mold/mold_*.js (all 18 paper methods, ES6/Esprima-3.1.3 compatible, independent snapshots per call)
//   2. docs/evaluation_cases/reruns/2026-12-07-dll-fair-passthrough/kanon_18_requests/<slug>.json
// directly from the verified demonstration snapshots in:
//   - 2026-12-07-dll-whole-state-baseline/requests/<method>.json (7 DLNode methods)
//   - 2026-12-06-structural-hardness/requests/<key>/<N>.json (3 DLNode + 3 CircularDLNode + 4 TreeNode + 1 ParentTreeNode)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");
const dllBaseReqDir = path.join(repoRoot, "docs/evaluation_cases/reruns/2026-12-07-dll-whole-state-baseline/requests");
const structReqDir = path.join(repoRoot, "docs/evaluation_cases/reruns/2026-12-06-structural-hardness/requests");
const moldDir = path.join(repoRoot, "Kanon/examples/mold");
const outReqDir = path.join(here, "kanon_18_requests");

const CLASS_DEFS = {
  DLNode: {
    fields: ["val", "prev", "next"],
    validationClass: {
      name: "DLNode",
      source: "class DLNode {}",
      instance: { val: { undefined: true }, prev: null, next: null },
    },
  },
  CircularDLNode: {
    fields: ["val", "prev", "next"],
    validationClass: {
      name: "CircularDLNode",
      source: "class CircularDLNode {}",
      instance: { val: { undefined: true }, prev: null, next: null },
    },
  },
  TreeNode: {
    fields: ["val", "left", "right"],
    validationClass: {
      name: "TreeNode",
      source: "class TreeNode {}",
      instance: { val: { undefined: true }, left: null, right: null },
    },
  },
  ParentTreeNode: {
    fields: ["val", "left", "right", "parent"],
    validationClass: {
      name: "ParentTreeNode",
      source: "class ParentTreeNode {}",
      instance: { val: { undefined: true }, left: null, right: null, parent: null },
    },
  },
};

const SOURCES = [
  {
    slug: "mold_dll_setAt",
    src: path.join(dllBaseReqDir, "setAt.json"),
    targetClass: "DLNode",
    methodName: "setAt",
    comment: [
      "MOLD Demo (DLNode setAt): overwrite val at 0-based index i (0 <= i < len).",
      "For each call (set test): Add Node(Literal: v) and Edit Edge \"val\" on node[i] -> v.",
    ],
  },
  {
    slug: "mold_dll_append",
    src: path.join(dllBaseReqDir, "append.json"),
    targetClass: "DLNode",
    methodName: "append",
    comment: [
      "MOLD Demo (DLNode append): append new DLNode(v) to the tail (len >= 1).",
      "For each call (set test): Add Node(\"DLNode\"), Add Node(Literal: v),",
      "  Add Edge \"val\" (newNode -> v), Add Edge \"prev\" (newNode -> tail), Add Edge \"next\" (tail -> newNode).",
    ],
  },
  {
    slug: "mold_dll_prepend",
    src: path.join(dllBaseReqDir, "prepend.json"),
    targetClass: "DLNode",
    methodName: "prepend",
    comment: [
      "MOLD Demo (DLNode prepend): prepend new DLNode(v) before head and return it.",
      "For each call (set test): Add Node(\"DLNode\"), Add Node(Literal: v),",
      "  Add Edge \"val\", Add Edge \"next\" (newNode -> this), Add Edge \"prev\" (this -> newNode), return newNode.",
    ],
  },
  {
    slug: "mold_dll_insertAfterAt",
    src: path.join(dllBaseReqDir, "insertAfterAt.json"),
    targetClass: "DLNode",
    methodName: "insertAfterAt",
    comment: [
      "MOLD Demo (DLNode insertAfterAt): insert new DLNode(v) after 0-based index i (0 <= i <= len - 2).",
      "For each call (set test): create newNode(v), link val/prev/next, edit p.next -> newNode and q.prev -> newNode.",
    ],
  },
  {
    slug: "mold_dll_popBack",
    src: path.join(dllBaseReqDir, "popBack.json"),
    targetClass: "DLNode",
    methodName: "popBack",
    comment: [
      "MOLD Demo (DLNode popBack): detach the tail node from a list of length >= 2.",
      "For each call (set test): Delete Edge \"next\" (penultimate -> tail) and Delete Edge \"prev\" (tail -> penultimate).",
    ],
  },
  {
    slug: "mold_dll_popFront",
    src: path.join(dllBaseReqDir, "popFront.json"),
    targetClass: "DLNode",
    methodName: "popFront",
    comment: [
      "MOLD Demo (DLNode popFront): detach head (len >= 2) and return new head.",
      "For each call (set test): Delete Edge \"next\" (this -> nextHead), Delete Edge \"prev\" (nextHead -> this), return nextHead.",
    ],
  },
  {
    slug: "mold_dll_removeAt",
    src: path.join(dllBaseReqDir, "removeAt.json"),
    targetClass: "DLNode",
    methodName: "removeAt",
    comment: [
      "MOLD Demo (DLNode removeAt): bypass node at interior index i (1 <= i <= len - 2).",
      "For each call (set test): Edit Edge node[i-1].next -> node[i+1] and Edit Edge node[i+1].prev -> node[i-1].",
    ],
  },
  {
    slug: "mold_dll_concat",
    src: path.join(structReqDir, "dll_concat/N4.json"),
    targetClass: "DLNode",
    methodName: "concat",
    comment: [
      "MOLD Demo (DLNode concat): concatenate disjoint DLNode list other onto tail of this (len >= 1).",
      "For each call (set test): Add Edge \"next\" (tail -> other) and Add Edge \"prev\" (other -> tail).",
    ],
  },
  {
    slug: "mold_dll_swapAdjacentAt",
    src: path.join(structReqDir, "dll_swapAdjacentAt/N4.json"),
    targetClass: "DLNode",
    methodName: "swapAdjacentAt",
    comment: [
      "MOLD Demo (DLNode swapAdjacentAt): swap adjacent nodes at i and i + 1 (1 <= i <= len - 3).",
      "For each call (set test): rewire all 6 bidirectional edges around node[i-1], node[i], node[i+1], node[i+2].",
    ],
  },
  {
    slug: "mold_dll_splitAfterAt",
    src: path.join(structReqDir, "dll_splitAfterAt/N4.json"),
    targetClass: "DLNode",
    methodName: "splitAfterAt",
    comment: [
      "MOLD Demo (DLNode splitAfterAt): split after index i (0 <= i <= len - 2) and return second half.",
      "For each call (set test): Delete Edge p.next -> r, Delete Edge r.prev -> p, Drag Edge \"return\" -> r.",
    ],
  },
  {
    slug: "mold_cdll_insertAfterAt",
    src: path.join(structReqDir, "cdll_insertAfterAt/N4.json"),
    targetClass: "CircularDLNode",
    methodName: "insertAfterAt",
    comment: [
      "MOLD Demo (CircularDLNode insertAfterAt): insert new CircularDLNode(v) after index i (0 <= i <= len - 1).",
      "For each call (set test): create newNode(v), link val/prev/next, edit p.next -> newNode and q.prev -> newNode.",
    ],
  },
  {
    slug: "mold_cdll_insertBeforeAt",
    src: path.join(structReqDir, "cdll_insertBeforeAt/N4.json"),
    targetClass: "CircularDLNode",
    methodName: "insertBeforeAt",
    comment: [
      "MOLD Demo (CircularDLNode insertBeforeAt): insert new CircularDLNode(v) before index i (0 <= i <= len - 1).",
      "For each call (set test): create newNode(v), link val/prev/next, edit q.prev.next -> newNode and q.prev -> newNode.",
    ],
  },
  {
    slug: "mold_cdll_removeAt",
    src: path.join(structReqDir, "cdll_removeAt/N4.json"),
    targetClass: "CircularDLNode",
    methodName: "removeAt",
    comment: [
      "MOLD Demo (CircularDLNode removeAt): remove node at index i (1 <= i <= len - 1, tail included).",
      "For each call (set test): Edit Edge p.next -> q and Edit Edge q.prev -> p.",
    ],
  },
  {
    slug: "mold_tree_rotateLeft",
    src: path.join(structReqDir, "bt_rotateLeft/N2.json"),
    targetClass: "TreeNode",
    methodName: "rotateLeft",
    comment: [
      "MOLD Demo (TreeNode rotateLeft): left rotation returning new subtree root.",
      "For each call (set test): Edit Edge this.right -> x.left, Edit Edge x.left -> this, Drag Edge \"return\" -> x.",
    ],
  },
  {
    slug: "mold_tree_rotateLeftRight",
    src: path.join(structReqDir, "bt_rotateLeftRight/N2.json"),
    targetClass: "TreeNode",
    methodName: "rotateLeftRight",
    comment: [
      "MOLD Demo (TreeNode rotateLeftRight): AVL LR double rotation returning new root.",
      "For each call (set test): Edit y.right -> t2, this.left -> t3, x.left -> y, x.right -> this, return x.",
    ],
  },
  {
    slug: "mold_tree_detachLeftmost",
    src: path.join(structReqDir, "bt_detachLeftmost/N3.json"),
    targetClass: "TreeNode",
    methodName: "detachLeftmost",
    comment: [
      "MOLD Demo (TreeNode detachLeftmost): detach the leftmost node from its parent.",
      "For each call (set test): Delete Edge \"left\" (parentOfLeftmost -> leftmost).",
    ],
  },
  {
    slug: "mold_tree_graftLeftmost",
    src: path.join(structReqDir, "bt_graftLeftmost/N4.json"),
    targetClass: "TreeNode",
    methodName: "graftLeftmost",
    comment: [
      "MOLD Demo (TreeNode graftLeftmost): attach subtree sub as left child of the leftmost node.",
      "For each call (set test): Add Edge \"left\" (leftmost -> sub).",
    ],
  },
  {
    slug: "mold_ptree_insertLeftmost",
    src: path.join(structReqDir, "pt_insertLeftmost/N4.json"),
    targetClass: "ParentTreeNode",
    methodName: "insertLeftmost",
    comment: [
      "MOLD Demo (ParentTreeNode insertLeftmost): insert new ParentTreeNode(v) as leftmost leaf with parent link.",
      "For each call (set test): Add Node(\"ParentTreeNode\"), Add Node(Literal: v), Add Edge val/parent/left.",
    ],
  },
];

const varSafe = (prefix, id) => `${prefix}_${String(id).replace(/[^A-Za-z0-9_$]/g, "_")}`;

const normalizeRequestClass = (rawReq, targetClass) => {
  const req = JSON.parse(JSON.stringify(rawReq));
  for (const call of req.method_calls) {
    call.receiverClassName = targetClass;
    for (const op of call.operations) {
      if (op.editType === "addNode" && !op.isLiteral) {
        op.label = targetClass;
      }
    }
  }
  req.validation.classes = [CLASS_DEFS[targetClass].validationClass];
  for (const vc of req.validation.cases) {
    for (const obj of vc.objects) {
      obj.className = targetClass;
    }
  }
  return req;
};

const renderJs = (entry, req) => {
  const cls = CLASS_DEFS[entry.targetClass];
  const params = req.method_calls[0].methodParamNames;
  const lines = [];
  for (const c of entry.comment) {
    lines.push(`// ${c}`);
  }
  lines.push(`class ${entry.targetClass} {`);
  lines.push("    constructor(val) {");
  for (const f of cls.fields) {
    lines.push(f === "val" ? "        this.val = val;" : `        this.${f} = null;`);
  }
  lines.push("    }");
  lines.push("");
  lines.push(`    ${entry.methodName}(${params.join(", ")}) {`);
  lines.push("    }");
  lines.push("}");

  for (let idx = 0; idx < req.method_calls.length; idx += 1) {
    const call = req.method_calls[idx];
    const vc = req.validation.cases[idx];
    const prefix = `s${idx + 1}`;
    // Nodes created by an earlier sequential demo carry Kanon temp ids such as `__main1t1`;
    // renumber such a call's objects as n1, n2, ... in list order so the sample reads naturally.
    const hasTempIds = vc.objects.some((obj) => String(obj.id).startsWith("__"));
    const names = new Map(vc.objects.map((obj, k) => [obj.id, hasTempIds ? `n${k + 1}` : obj.id]));
    const name = (id) => varSafe(prefix, names.get(id) ?? id);
    lines.push("");
    for (const obj of vc.objects) {
      lines.push(`let ${name(obj.id)} = new ${entry.targetClass}(${obj.fields.val});`);
    }
    for (const obj of vc.objects) {
      for (const f of cls.fields) {
        if (f === "val") continue;
        const v = obj.fields[f];
        if (v && typeof v === "object" && "ref" in v) {
          lines.push(`${name(obj.id)}.${f} = ${name(v.ref)};`);
        }
      }
    }
    const renderedArgs = call.arguments.map((a) =>
      a && typeof a === "object" && "ref" in a ? name(a.ref) : JSON.stringify(a),
    );
    lines.push(`${name(call.receiverObject)}.${entry.methodName}(${renderedArgs.join(", ")});`);
  }
  return lines.join("\n") + "\n";
};

fs.mkdirSync(moldDir, { recursive: true });
fs.mkdirSync(outReqDir, { recursive: true });

for (const entry of SOURCES) {
  const rawReq = JSON.parse(fs.readFileSync(entry.src, "utf8"));
  const normReq = normalizeRequestClass(rawReq, entry.targetClass);
  const jsText = renderJs(entry, normReq);
  fs.writeFileSync(path.join(moldDir, `${entry.slug}.js`), jsText, "utf8");
  fs.writeFileSync(path.join(outReqDir, `${entry.slug}.json`), JSON.stringify(normReq, null, 2) + "\n", "utf8");
  console.log(`Generated ${entry.slug}.js (${normReq.method_calls.length} calls)`);
}
