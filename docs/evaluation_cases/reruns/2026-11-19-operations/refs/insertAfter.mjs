import { recorded } from '../recorded.mjs';
const r = recorded.find((x) => x.name === "insertAfter");
export const classSource = r.classSource;
export const cases = r.cases();
