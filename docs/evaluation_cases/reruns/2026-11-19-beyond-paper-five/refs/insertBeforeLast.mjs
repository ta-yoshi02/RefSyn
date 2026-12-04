import { programs, classSource as source, heldOutCases } from '../programs.mjs';
const program = programs.find((p) => p.name === "insertBeforeLast");
export const classSource = source(program);
export const cases = heldOutCases(program);
