import { programs, classSourceOf } from '../programs.mjs';
const program = programs.find((p) => p.name === "remove");
export const classSource = classSourceOf(program.className, [program.method]);
export const cases = program.heldOut;
