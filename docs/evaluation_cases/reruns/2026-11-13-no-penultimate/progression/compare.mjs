import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir=dirname(fileURLToPath(import.meta.url));
const summary=[];
const evaluate=(helpers,method)=>{
 const C=new Function(`return class Node {constructor(v){this.next=null;this.val=v;} ${helpers.join('\n')} ${method}}`)();
 const rows=[];
 for(let length=2;length<=24;length++)for(const pattern of ['ascending','same','negative','alternating']){
  const nodes=Array.from({length},(_,i)=>new C(pattern==='same'?7:pattern==='negative'?-i-1:pattern==='alternating'?i%2:i+1));
  nodes.forEach((n,i)=>{n.next=nodes[i+1]??null;});
  const ids=new Map(nodes.map((n,i)=>[n,i]));
  const expected=nodes.map((n,i)=>({val:n.val,next:i>=length-2?null:i+1}));
  let error=null,returned;
  try{returned=nodes[0].popBack();}catch(e){error=String(e);}
  const actual=nodes.map(n=>({val:n.val,next:n.next===null?null:ids.get(n.next)??'foreign'}));
  rows.push({length,pattern,agrees:error===null&&returned===undefined&&JSON.stringify(expected)===JSON.stringify(actual),error,expected,actual});
 }
 return {passed:rows.filter(r=>r.agrees).length,total:rows.length,passingLengths:[...new Set(rows.filter(r=>r.agrees).map(r=>r.length))],rows};
};
for(const group of ['','varied-values/'])for(let examples=3;examples<=10;examples++){
 const path=join(dir,group,`examples-${examples}`),r=JSON.parse(fs.readFileSync(join(path,'response.json'),'utf8'));
 const row={group:group||'ascending-added-values',examples,validation:r.validation};
 if(r.composed_method_code){const result=evaluate(r.code,r.composed_method_code);fs.writeFileSync(join(path,'comparison.json'),JSON.stringify(result,null,2));Object.assign(row,{passed:result.passed,total:result.total,passingLengths:result.passingLengths});}
 summary.push(row);
}
const manual=fs.readFileSync(join(dir,'manual-recursive-helper.js'),'utf8');
const result=evaluate([manual],'popBack(){this.popBack_h0().next=null;}');
fs.writeFileSync(join(dir,'manual-recursive-comparison.json'),JSON.stringify({provenance:'Manually constructed, not synthesized',...result},null,2));
summary.push({group:'manual-recursive-candidate',passed:result.passed,total:result.total});
for(const file of ['../without-response.json','ui-three-response.json']){
 const r=JSON.parse(fs.readFileSync(join(dir,file),'utf8'));const result=evaluate(r.code,r.composed_method_code);
 fs.writeFileSync(join(dir,file.startsWith('../')?'original-two-comparison.json':'ui-three-comparison.json'),JSON.stringify(result,null,2));
 summary.push({group:file.startsWith('../')?'original-two':'ui-three',passed:result.passed,total:result.total,passingLengths:result.passingLengths});
}
for(const candidate of JSON.parse(fs.readFileSync(join(dir,'heap-measure-search.json'),'utf8'))){if(candidate.compiled){const result=evaluate([candidate.compiled],'popBack(){this.popBack_h0().next=null;}');fs.writeFileSync(join(dir,`heap-measure-${candidate.library}-comparison.json`),JSON.stringify(result,null,2));summary.push({group:'heap-measure-'+candidate.library,passed:result.passed,total:result.total});}}
const searchPath=join(dir,'extended-search-audit.json');
if(fs.existsSync(searchPath))for(const candidate of JSON.parse(fs.readFileSync(searchPath,'utf8'))){if(candidate.compiled){const result=evaluate([candidate.compiled],'popBack(){this.popBack_h0().next=null;}');fs.writeFileSync(join(dir,`extended-${candidate.library}-comparison.json`),JSON.stringify(result,null,2));summary.push({group:'extended-search-'+candidate.library,passed:result.passed,total:result.total,passingLengths:result.passingLengths});}}
fs.writeFileSync(join(dir,'comparison-summary.json'),JSON.stringify(summary,null,2));
console.log(JSON.stringify(summary,null,2));
