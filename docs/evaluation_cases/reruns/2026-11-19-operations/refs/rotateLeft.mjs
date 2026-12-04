import { recorded } from '../recorded.mjs';
const r = recorded.find((x) => x.name === "rotateLeft");
export const classSource = r.classSource;
export const cases = r.cases();
