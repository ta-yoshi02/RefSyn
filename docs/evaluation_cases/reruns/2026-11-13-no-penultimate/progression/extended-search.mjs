import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseJsonSynthesisSpec, prepareJsonSynthesisJob } from '../../../../../external/escher-ts/dist/components/user-friendly-json.js';
import { recursiveImpl, anyArgSmaller } from '../../../../../external/escher-ts/dist/components/component.js';
import { valueRef, equalTermValue } from '../../../../../external/escher-ts/dist/types/value.js';
import { varTerm as v, componentTerm as c, ifTerm, showTerm } from '../../../../../external/escher-ts/dist/types/term.js';
import { AscendRecSynthesizer } from '../../../../../external/escher-ts/dist/synthesis/ascendrec/synthesizer.js';
import { compileRefsynMethod } from '../../../../../runtime/refsyn-escher-adapter.mjs';
const dir=dirname(fileURLToPath(import.meta.url));
const raw=JSON.parse(fs.readFileSync(join(dir,'varied-values/examples-5/tasks.json'),'utf8'))[0];
const job=prepareJsonSynthesisJob(parseJsonSynthesisSpec(JSON.stringify(raw)));
const next = x => c('nextOf',[x,v('nodeHeap'),v('nodeHeap')]);
const body=ifTerm(c('isNull',[next(next(v('thisRef')))]),v('thisRef'),c(job.functionName,job.inputNames.map(n=>n==='thisRef'?next(v(n)):v(n))));
const signature={name:job.functionName,argNames:job.inputNames,inputTypes:job.inputTypes,returnType:job.returnType};
const rows=[];
for (const enforceDecreasingMeasure of [true,false]) {
 const impl=recursiveImpl(signature,job.env,anyArgSmaller,body,{enforceDecreasingMeasure});
 rows.push({enforceDecreasingMeasure,results:job.examples.map(([args,expected])=>{const actual=impl.executeEfficient(args);return {receiver:args[0],next:job.env.get('nextOf').executeEfficient([args[0],args[1],args[1]]),expected,actual,agrees:equalTermValue(expected,actual)};})});
}
const calls=job.examples.map(([args])=>{const moved=[valueRef(args[0].value+1),...args.slice(1)];return {originalRef:args[0],nextRef:moved[0],accepted: anyArgSmaller(moved,args)};});
const compiled=compileRefsynMethod(raw,job,body);
fs.writeFileSync(join(dir,'manual-recursive-helper.js'),compiled+'\n');
fs.writeFileSync(join(dir,'recursion-audit.json'),JSON.stringify({provenance:'Manually constructed candidate; not synthesized',body:showTerm(body),compiled,recursiveInvariantArgIndices:job.recursiveInvariantArgIndices,calls,rows},null,2));
console.log(JSON.stringify({manualCandidate:showTerm(body),measureResults:rows.map(r=>({enforce:r.enforceDecreasingMeasure,passed:r.results.filter(x=>x.agrees).length,total:r.results.length})),calls}));
const summary=[];
for (const library of ['fields-only','minimal']) {
 const env=library==='minimal'?new Map([...job.env].filter(([n])=>['isNull','nextOf'].includes(n))):new Map([...job.env].filter(([n])=>!['last_ptr','nthNextRef','findByValueRef'].includes(n)));
 const enforceDecreasingMeasure=false;
 let diagnostics;
 const synth=new AscendRecSynthesizer({maxCost:32,timeoutMs:15000,searchSizeFactor:3,useReductionRules:true,onlyForwardSearch:false,argListCompare:anyArgSmaller,enforceDecreasingMeasure,onDiagnostics:d=>{diagnostics=d;}});
 const start=Date.now();const result=synth.synthesize(job.functionName,job.inputTypes,job.inputNames,job.returnType,env,job.examples);
 const row={library,enforceDecreasingMeasure,maxCost:32,timeoutMs:15000,elapsedMs:Date.now()-start,term:result?showTerm(result.program.body):null,diagnosticStatus:diagnostics?.status,levels:diagnostics?.levels?.length};
 if(result)row.compiled=compileRefsynMethod(raw,job,result.program.body);
 summary.push(row);fs.writeFileSync(join(dir,'extended-search-audit.json'),JSON.stringify(summary,null,2)); console.log(JSON.stringify(row));
}
