remove_h0(node) { const __refsynCount = (__refsynObj) => { const __refsynSeen = new Set(); const __refsynStack = [__refsynObj]; while (__refsynStack.length > 0) { const __refsynCur = __refsynStack.pop(); if (__refsynCur === null || typeof __refsynCur !== "object" || __refsynSeen.has(__refsynCur)) { continue; } __refsynSeen.add(__refsynCur); __refsynStack.push((__refsynCur).next); } return __refsynSeen.size; }; const __refsynRec = (__refsynSelf, node) => ((node === (__refsynSelf).next)) ? (__refsynSelf) : (((__refsynNext, __refsynArg0) => { if (!(__refsynCount(__refsynNext) < __refsynCount(__refsynSelf))) { throw new RangeError("refsyn: remove_h0 recursion does not shrink its receiver"); } return __refsynRec(__refsynNext, __refsynArg0); })((__refsynSelf).next, node)); return __refsynRec(this, node); }
remove_h1(node, hole0) { return (node).next; }
remove_h2(node, hole0, hole1) { return node; }
remove(node) {
    const hole0 = this.remove_h0(node);
    const hole1 = this.remove_h1(node, hole0);
    const hole2 = this.remove_h2(node, hole0, hole1);
    hole0.next = hole1;
    hole2.next = null;
}