import fs from 'node:fs';
import { dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir=dirname(fileURLToPath(import.meta.url));
const req=JSON.parse(fs.readFileSync(join(dir,'varied-values/examples-5/request.json'),'utf8'));
const candidate=JSON.parse(fs.readFileSync(join(dir,'heap-measure-minimal-response.json'),'utf8'));
const rows=[];
for(let i=0;i<req.method_calls.length;i++){
 const call=req.method_calls[i],snapshot=req.validation.cases[i];
 const C=new Function(`return class Node { ${candidate.code[0]} ${candidate.composed_method_code} }`)();
 const objects=new Map(snapshot.objects.map(o=>[o.id,Object.create(C.prototype)]));
 for(const o of snapshot.objects)for(const [f,v] of Object.entries(o.fields))objects.get(o.id)[f]=v&&typeof v==='object'&&'ref'in v?objects.get(v.ref):v;
 const ids=new Map([...objects].map(([id,o])=>[o,id]));
 const inner=C.prototype.popBack_h0,all=[],top=[];let depth=0;
 C.prototype.popBack_h0=function(...args){const outer=depth===0;depth++;try{const result=inner.apply(this,args);all.push(ids.get(result));if(outer)top.push(ids.get(result));return result;}finally{depth--;}};
 objects.get(call.receiverObject).popBack();
 rows.push({call:call.callLabel,helperReturnCount:all.length,helperReturns:all,topLevelReturn:top,expected:candidate.hole_checks[0].expected[i],topLevelMatches:top.length===1&&top[0]===candidate.hole_checks[0].expected[i].ref});
}
fs.writeFileSync(join(dir,'helper-call-audit.json'),JSON.stringify(rows,null,2));console.log(JSON.stringify(rows,null,2));
