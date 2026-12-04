import { programs, classSourceOf } from '../programs.mjs';
const program = programs.find((p) => p.name === "unlinkAfter");
export const classSource = classSourceOf(program.className, [program.method]);
export const cases = program.heldOut;
