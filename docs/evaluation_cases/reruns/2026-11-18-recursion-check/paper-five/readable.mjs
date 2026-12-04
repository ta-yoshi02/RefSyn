// Reads an escher-ts term (showTerm output, as in a response's `rendered`) as short JS-like text,
// dropping heap arguments. For people only; the code that ran is the response's `code`.
// Parser for showTerm output: `if C then A else B`, `name(arg, ...)`, `@var`.
const parse = (text) => {
  let i = 0;
  const ws = () => { while (text[i] === ' ' || text[i] === '\n') i += 1; };
  const word = () => { ws(); const m = /^[@A-Za-z_$][\w$]*/.exec(text.slice(i)); if (!m) throw new Error(`parse error at ${i}: ${text.slice(i, i + 30)}`); i += m[0].length; return m[0]; };
  const expect = (s) => { ws(); if (!text.startsWith(s, i)) throw new Error(`expected ${s} at ${i}`); i += s.length; };
  const term = () => {
    ws();
    if (/^if\s/.test(text.slice(i))) { word(); const c = term(); expect('then'); const a = term(); expect('else'); const b = term(); return { kind: 'if', c, a, b }; }
    const w = word();
    if (w.startsWith('@')) return { kind: 'var', name: w.slice(1) };
    ws(); const args = [];
    if (text[i] === '(') { i += 1; ws(); if (text[i] !== ')') { for (;;) { args.push(term()); ws(); if (text[i] === ',') { i += 1; continue; } break; } } expect(')'); }
    return { kind: 'call', name: w, args };
  };
  const t = term(); ws(); if (i !== text.length) throw new Error(`trailing text: ${text.slice(i)}`); return t;
};

const isHeap = (t) => t.kind === 'var' && /Heap$/.test(t.name);
const show = (t, hole) => {
  const s = (x) => show(x, hole);
  if (t.kind === 'var') return t.name === 'thisRef' ? 'this' : t.name;
  if (t.kind === 'if') return `(${s(t.c)} ? ${s(t.a)} : ${s(t.b)})`;
  const a = t.args;
  const field = /^(\w+)Of$/.exec(t.name), has = /^has([A-Z]\w*)$/.exec(t.name);
  if (t.name === 'loadInt') return s(a[1]);
  if (field && field[1] === 'val') return `${s(a[0])}.val`;
  if (field) return `${s(a[0])}.${field[1]}`;
  if (has) return `(${s(a[0])}.${has[1][0].toLowerCase() + has[1].slice(1)} !== null)`;
  const ops = { isNull: (x) => `${x} === null`, isZero: (x) => `${x} === 0`, isNonNeg: (x) => `${x} >= 0`, dec: (x) => `${x} - 1`, inc: (x) => `${x} + 1`, not: (x) => `!${x}` };
  if (ops[t.name]) return `(${ops[t.name](s(a[0]))})`;
  if (t.name === 'zero') return '0';
  if (t.name === 'trueConst' || t.name === 'falseConst') return t.name === 'trueConst' ? 'true' : 'false';
  if (t.name === 'equal') return `(${s(a[0])} === ${s(a[1])})`;
  if (t.name === 'and' || t.name === 'or') return `(${s(a[0])} ${t.name === 'and' ? '&&' : '||'} ${s(a[1])})`;
  const named = { last_ptr: 'lastPtr', penultimateRef: 'penultimate', nthNextRef: 'nthNext', findByValueRef: 'findByValue' };
  const args = a.filter((x) => !isHeap(x)).map(s);
  if (t.name === hole) return `${hole}(${args.join(', ')})`;
  return `${named[t.name] ?? t.name}(${args.join(', ')})`;
};

export const readable = (rendered) => {
  const [head, body] = rendered.split(/=\n\s*/);
  const name = head.slice(0, head.indexOf('('));
  const params = [...head.matchAll(/@(\w+):/g)].map((m) => m[1]).filter((p) => !/Heap$/.test(p)).map((p) => (p === 'thisRef' ? 'this' : p));
  return `${name}(${params.join(', ')}) = ${show(parse(body.trim()), name)}`;
};

