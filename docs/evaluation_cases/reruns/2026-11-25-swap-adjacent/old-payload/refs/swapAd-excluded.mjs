import { classSource as s, all } from './cases.mjs';
export const classSource = s;
export const cases = all.filter((c) => !c.valid);
