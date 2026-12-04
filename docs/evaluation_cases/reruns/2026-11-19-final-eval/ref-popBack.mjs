import { classSource as withMethod, references, cases as make } from './inputs.mjs';
export const classSource = withMethod(references.popBack);
export const cases = make('popBack');
