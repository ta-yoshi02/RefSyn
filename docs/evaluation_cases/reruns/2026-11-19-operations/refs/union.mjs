import { recorded } from '../recorded.mjs';
const r = recorded.find((x) => x.name === "union");
export const classSource = r.classSource;
export const cases = r.cases();
