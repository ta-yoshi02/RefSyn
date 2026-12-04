# Development patch (2026-12-03): copies escher-ts' dist and changes the AscendRec cost of a recursive
# call so that an argument passed through unchanged (the parameter itself, in its own position) costs 0.
# Every other argument term keeps its usual cost. Enabled only when ESCHER_TS_FREE_PASSTHROUGH=1;
# with ESCHER_TS_FREE_PASSTHROUGH=heaps only the invariant arguments (the heaps) are free, and they are
# always passed through.
# Usage: python3 patch_passthrough.py <escher-ts dir> <output dir>
import pathlib, shutil, sys
src, out = map(pathlib.Path, sys.argv[1:])
if out.exists():
    shutil.rmtree(out)
out.mkdir(parents=True)
shutil.copytree(src / 'dist', out / 'dist')
shutil.copy(src / 'package.json', out / 'package.json')
f = out / 'dist/synthesis/ascendrec/synthesizer.js'
s = f.read_text()
anchor = "                const partitionKey = `${arity}:${costLeft}`;\n"
assert s.count(anchor) == 1
patch = r'''                const freeMode = process.env.ESCHER_TS_FREE_PASSTHROUGH;
                if (isRecCall && (freeMode === "1" || freeMode === "heaps")) {
                    // The recursive call's return type is the goal type, so it belongs to the first phase.
                    if (!synBoolAndReturnType) {
                        continue;
                    }
                    const passthrough = impl.inputTypes.map((type, idx) => ({
                        term: varTerm(inputNames[idx]),
                        valueVector: inputs.map((args) => args[idx]),
                        type,
                    }));
                    const free = (idx) => freeMode === "1" || config.recursiveInvariantArgIndices.includes(idx);
                    const slotOptions = (idx, c) => {
                        if (freeMode === "heaps" && config.recursiveInvariantArgIndices.includes(idx)) {
                            return c === 0 ? [passthrough[idx]] : [];
                        }
                        if (c === 0) {
                            return free(idx) ? [passthrough[idx]] : [];
                        }
                        return state.nonRecEntriesOfCostAndType(c, impl.inputTypes[idx]);
                    };
                    const evalProduct = (lists) => forEachCartesianProduct(lists, (product) => {
                        phase.productsEvaluated += 1;
                        if (timedOut()) {
                            return false;
                        }
                        const term = componentTerm(impl.name, product.map((entry) => entry.term));
                        const valueVector = outputs.map((_, exId) => {
                            const args = product.map((entry) => entry.valueVector[exId]);
                            if (config.enforceDecreasingMeasure && !argDecrease(args, exId)) {
                                return valueError;
                            }
                            if (!recursiveInvariantOk(args, exId)) {
                                return valueError;
                            }
                            return impl.execute(args);
                        });
                        if (config.deleteAllErr && !notAllErr(valueVector)) {
                            phase.prunedAllErr += 1;
                            return true;
                        }
                        const added = state.registerTermAtLevel(cost, impl.returnType, term, valueVector);
                        if (added) {
                            if (valueVector.some((v) => v.tag === "unknown")) {
                                phase.registeredRec += 1;
                            }
                            else {
                                phase.registeredNonRec += 1;
                            }
                        }
                        return true;
                    });
                    const chosen = [];
                    let ok = true;
                    const dfs = (idx, remaining) => {
                        if (idx === arity) {
                            if (remaining === 0) {
                                ok = evalProduct(chosen.slice());
                            }
                            return;
                        }
                        for (let c = idx === arity - 1 ? remaining : 0; c <= remaining && ok; c += 1) {
                            const options = slotOptions(idx, c);
                            if (options.length === 0) {
                                continue;
                            }
                            chosen.push(options);
                            dfs(idx + 1, remaining - c);
                            chosen.pop();
                        }
                    };
                    dfs(0, costLeft);
                    if (!ok) {
                        return false;
                    }
                    continue;
                }
'''
f.write_text(s.replace(anchor, patch + anchor))
print('patched', f)
