import { classSource as withMethod, references, cases as make } from './inputs.mjs';
export const classSource = withMethod(references.append);
export const cases = make('append');
