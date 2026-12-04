// Re-synthesis after code is applied: what Kanon's validation capture and edit replay do.
// Kanon/src/js/testize.js is loaded unmodified into a vm; each "run" calls the functions the
// instrumented call wrapper calls, in its order (ast-transforms.js:487-500, 575, 610-628, 644, 790):
//   storeCallArguments (pre-call capture) -> existing method -> confirmValidationPreState -> testAndOverride
// and setTest's copy of the capture into the stored demonstration (testize.js:3119).
// Usage (repository root): node docs/evaluation_cases/reruns/2026-11-20-kanon-resynthesis/repro.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const esprima = createRequire(join(root, 'Kanon/package.json'))('esprima');
const clone = (x) => JSON.parse(JSON.stringify(x));

const CLASS = (body) => `class Node {
    constructor() {
        this.next = null;
    }

    insertBeforeLast(x) {${body}
    }
}
`;
const EMPTY = CLASS('');
// Correct code, as applied after the first synthesis.
const CORRECT = CLASS(`
        let p = this;
        while (p.next.next !== null) p = p.next;
        const n = new this.constructor();
        n.val = x;
        n.next = p.next;
        p.next = n;`);
// Insufficient code: right for a two-node list only (it inserts after the receiver).
// (`new this.constructor()` stands for `new Node()`, so that the created object gets a Kanon id.)
const AFTER_HEAD = CLASS(`
        const n = new this.constructor();
        n.val = x;
        n.next = this.next;
        this.next = n;`);

function kanon() {
    let source = EMPTY;
    const context = vm.createContext({
        __$__: { editor: { getValue: () => source } },
        jQuery: { extend: (deep, target, ...sources) => Object.assign(target, ...sources.map(clone)) },
        esprima, console: { log() {}, warn() {}, error: console.error },
    });
    // Kanon's own helper (setup.js:17): a non-enumerable, read-only property.
    vm.runInContext(`Object.setProperty = function (o, p, v) { if (o[p] === undefined) Object.defineProperty(o, p, { value: v, enumerable: false, writable: false, configurable: false }); };`, context);
    vm.runInContext(fs.readFileSync(join(root, 'Kanon/src/js/testize.js'), 'utf8'), context, { filename: 'testize.js' });
    const T = context.__$__.Testize;
    let created = 0;
    return {
        T,
        setSource(s) { source = s; },
        // Builds a list with Kanon-style ids in a class compiled from the current source.
        list(prefix, values) {
            const Node = vm.runInContext(`(${source.trim()})`, context);
            // The applied method's `new Node()` gets a runtime id, as Kanon's instrumentation gives one.
            context.Node = class extends Node { constructor() { super(); Object.defineProperty(this, '__id', { value: `main-call${prefix}-FunctionExpression5-new${++created}`, enumerable: false }); } };
            Object.defineProperty(context.Node, 'name', { value: 'Node' });
            const nodes = values.map((v, i) => {
                const n = Object.create(context.Node.prototype);
                n.next = null; n.val = v;
                Object.defineProperty(n, '__id', { value: `main-call${prefix + i}-FunctionDeclaration1-new1`, enumerable: false });
                Object.defineProperty(n, '__ClassName__', { value: 'Node', enumerable: false });
                return n;
            });
            nodes.forEach((n, i) => { n.next = nodes[i + 1] ?? null; });
            return nodes;
        },
        nodeClass: () => context.Node,
        // Runs the existing method on the list as compiled from the current source.
        call(receiver, x) { vm.runInContext(`(${source.trim()})`, context).prototype.insertBeforeLast.call(receiver, x); },
    };
}

const canonical = (example) => JSON.stringify({ arguments: example.arguments, objects: [...example.objects].sort((a, b) => (a.id < b.id ? -1 : 1)) });
const out = {};

// One call of the instrumented wrapper (testAndOverride is left out; see R3).
function run(k, label, list, x, { applied }) {
    k.T.storeCallArguments(label, 'main', [x], list[0], list);
    if (applied) k.call(list[0], x);
    k.T.confirmValidationPreState(label, 'main');
    return k.T.storedCallArguments[label].main.validation;
}

// R1. Correct code applied, demonstrations unchanged.
{
    const k = kanon();
    // Recording run: empty method. setTest copies this capture (testize.js:3119).
    k.T.initialize();
    const recorded = run(k, 'call3', k.list(1, [105, 213]), 800, { applied: false });
    const saved = clone(recorded);
    // The code is applied; the next run reaches the same pre-call heap and runs the method.
    k.setSource(CORRECT);
    k.T.initialize();
    const latest = run(k, 'call3', k.list(1, [105, 213]), 800, { applied: true });
    const forSynthesis = k.T.validationCaptureForSynthesis(saved, latest);
    out.R1_correct_code_same_demonstrations = {
        saved_capture_error: saved.error ?? null,
        latest_capture_error: latest.error ?? null,
        latest_pre_call_heap_equals_saved: canonical(latest.example) === canonical(saved.example),
        capture_used_for_synthesis_error: forSynthesis.error ?? null,
        // If the heap check were skipped, the saved capture would still be refused as stale,
        // because it carries the source of the recording run (the empty method).
        saved_capture_without_heap_check: k.T.validationPayload([{}], [saved]).error ?? 'accepted',
    };
}

// R2. Insufficient code applied, a counterexample demonstration added.
{
    const k = kanon();
    k.T.initialize();
    const saved3 = clone(run(k, 'call3', k.list(1, [105, 213]), 800, { applied: false }));
    k.setSource(AFTER_HEAD);
    k.T.initialize();
    const list3 = k.list(1, [105, 213]);
    const latest3 = run(k, 'call3', list3, 800, { applied: true });
    // The counterexample: a four-node list; the existing method inserts after the head (wrong).
    const list8 = k.list(4, [540, 633, 708, 860]);
    const latest8 = run(k, 'call8', list8, 801, { applied: true });
    const after8 = []; for (let n = list8[0]; n; n = n.next) after8.push(n.val);
    out.R2_insufficient_code_counterexample = {
        demo1_result_with_existing_method: (() => { const v = []; for (let n = list3[0]; n; n = n.next) v.push(n.val); return v; })(),
        demo1_capture_used_for_synthesis_error: k.T.validationCaptureForSynthesis(saved3, latest3).error ?? null,
        new_demo_heap_after_existing_method: after8,
        // setTest copies this capture into the new demonstration (testize.js:3119).
        new_demo_capture_error: latest8.error ?? null,
        new_demo_pre_call_capture_kept: latest8.example.objects.map((o) => o.fields.val),
    };
}

// R3. Why the check matters for the run itself: testAndOverride applies the stored edits to the
// heap the existing method left (applyMoldEdits). The edits were recorded on the pre-call heap.
{
    const k = kanon();
    k.setSource(AFTER_HEAD);
    k.T.initialize();
    const list8 = k.list(4, [540, 633, 708, 860]);
    const [A, B, C, D] = list8;
    k.T.storeCallArguments('call8', 'main', [801], A, list8);
    const preCall = clone(k.T.storedCallArguments.call8.main.validation);
    k.call(A, 801);                                   // existing method: 540 -> W -> 633 -> 708 -> 860
    // The demonstration (recorded from the pre-call heap, as openWin shows it): 708 -> N -> 860.
    k.T.storedTest.call8 = { main: { operations: [
        { editType: 'addNode', id: '__temp3', label: 'Node', isLiteral: false },
        { editType: 'addNode', id: '__temp4', label: '801', isLiteral: true, type: 'number' },
        { editType: 'addEdge', from: '__temp3', to: '__temp4', label: 'val' },
        { editType: 'addEdge', from: '__temp3', to: D.__id, label: 'next' },
        { editType: 'editEdgeReference', from: C.__id, oldTo: D.__id, newTo: '__temp3', label: 'next' },
    ] } };
    // As if confirmValidationPreState had not marked the capture: replay the edits on this heap.
    k.T.storedCallArguments.call8.main.validation = preCall;
    const reflected = k.T.applyMoldEdits(list8, {}, 'call8', 'main', { Node: k.nodeClass() });
    const values = []; for (let n = A; n; n = n.next) values.push(n.val);
    out.R3_replaying_pre_call_edits_after_the_existing_method = {
        apply_result: typeof reflected === 'string' ? reflected : 'applied',
        heap_after: values,
        expected_pre_call_plus_edits: [540, 633, 708, 801, 860],
    };
}

fs.writeFileSync(join(here, 'repro-results.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
