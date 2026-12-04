// Same three checks on the doubly-linked penultimateRef benchmark (next + prev), original and renumbered ids.
import fs from 'node:fs';
const R='/Users/taku/workspace/kenkyu/proj-ref/refsyn', E=R+'/external/escher-ts/dist';
const { parseJsonSynthesisSpec, prepareJsonSynthesisJob } = await import(E+'/components/user-friendly-json.js');
const { anyArgSmaller } = await import(E+'/components/component.js');
const { showTerm } = await import(E+'/types/term.js');
const { equalTermValue } = await import(E+'/types/value.js');
const { AscendRecSynthesizer } = await import(E+'/synthesis/ascendrec/synthesizer.js');
const D=R+'/docs/evaluation_cases/reruns/2026-11-17-id-renumbering';
const rows=[];
for (const f of ['original.json','renumbered.json']) {
  const task=JSON.parse(fs.readFileSync(D+'/'+f,'utf8'));
  const job=prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(task)));
  const classNames=task.classes.map(c=>c.name);
  const allPtr=task.classes.flatMap(c=>Object.entries(c.fields).filter(([,t])=>classNames.some(n=>t===`Ref[${n}]`)).map(([k])=>k));
  const ti=job.inputNames.indexOf('thisRef'), hi=job.inputNames.indexOf('nodeHeap'), inv=job.recursiveInvariantArgIndices;
  if(f==='original.json') console.log('inputs',job.inputNames,'invariant',inv,'ptrFields',allPtr);
  const same=(a,b)=>inv.every(i=>equalTermValue(a[i],b[i]));
  const reach=(fields)=>(ref,heap)=>{ if(ref?.tag!=='ref'||heap?.tag!=='list')return null; const seen=new Set(),st=[ref.value];
    while(st.length){const n=st.pop(); if(n===-1||seen.has(n))continue; const o=heap.elems[n]; if(n<0||o?.tag!=='object')return null; seen.add(n); for(const k of fields){const v=o.fields[k]; if(v?.tag==='ref')st.push(v.value);}} return seen.size; };
  const structural=(fields)=>{const r=reach(fields);return (a,b)=>{if(!same(a,b))return false;const x=r(a[ti],a[hi]),y=r(b[ti],b[hi]);return x!==null&&y!==null&&x<y;};};
  const mechs={ id:[anyArgSmaller,[]], 'structural(all ptr fields)':[structural(allPtr),inv], 'structural(next only)':[structural(['next']),inv], path:[(a,b)=>same(a,b)&&!equalTermValue(a[ti],b[ti]),inv] };
  for (const [m,[cmp,iv]] of Object.entries(mechs)) {
    let d; const s=new AscendRecSynthesizer({maxCost:20,timeoutMs:2000,searchSizeFactor:3,useReductionRules:true,onlyForwardSearch:false,argListCompare:cmp,enforceDecreasingMeasure:true,recursiveInvariantArgIndices:iv,onDiagnostics:x=>{d=x}});
    const t0=Date.now(); const r=s.synthesize(job.functionName,job.inputTypes,job.inputNames,job.returnType,job.env,job.examples);
    const row={file:f,mechanism:m,ms:Date.now()-t0,status:d?.status,level:d?.levels?.length,cost:r?.program.cost,term:r?showTerm(r.program.body):null};
    rows.push(row); console.log(f,m,row.status,row.level,row.ms+'ms','cost',row.cost??'-',(row.term??'').slice(0,110));
  }
}
fs.writeFileSync(new URL('./dll-results.json',import.meta.url),JSON.stringify(rows,null,2));
