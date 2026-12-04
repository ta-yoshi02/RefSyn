import fs from 'node:fs';
const R='/Users/taku/workspace/kenkyu/proj-ref/refsyn', E=R+'/external/escher-ts/dist';
const { parseJsonSynthesisSpec, prepareJsonSynthesisJob } = await import(E+'/components/user-friendly-json.js');
const { anyArgSmaller } = await import(E+'/components/component.js');
const { showTerm } = await import(E+'/types/term.js');
const { showType } = await import(E+'/types/type.js').catch(()=>({}));
const { AscendRecSynthesizer } = await import(E+'/synthesis/ascendrec/synthesizer.js');
const D=R+'/docs/evaluation_cases/reruns/2026-11-13-no-penultimate';
const files={two:D+'/without-tasks.json',three:D+'/progression/renumber/three-tasks.json',five:D+'/progression/varied-values/examples-5/tasks.json',five_rev:D+'/progression/renumber/reversed-tasks.json'};
let printed=false;
for (const [k,f] of Object.entries(files)) {
  const raw=JSON.parse(fs.readFileSync(f,'utf8')).find(x=>x.name==='popBack_h0');
  const job=prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(raw)));
  if(!printed){printed=true;console.log('inputs',job.inputNames.join(','),'invariant',JSON.stringify(job.recursiveInvariantArgIndices));
    for(const [n,c] of job.env) console.log(' comp',n,'->',JSON.stringify(c.returnType));}
  for (const inv of [[],job.recursiveInvariantArgIndices]) {
    let d; const s=new AscendRecSynthesizer({maxCost:20,timeoutMs:2000,searchSizeFactor:3,useReductionRules:true,onlyForwardSearch:false,argListCompare:anyArgSmaller,recursiveInvariantArgIndices:inv,onDiagnostics:x=>{d=x}});
    const r=s.synthesize(job.functionName,job.inputTypes,job.inputNames,job.returnType,job.env,job.examples);
    console.log(k,'invariant='+JSON.stringify(inv),d?.status,r?.program.cost??'-',r?showTerm(r.program.body).slice(0,90):'');
  }
}
