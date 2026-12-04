import fs from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validateWholeMethod } from '../../../../../runtime/whole-method-validation.mjs';
const dir=dirname(fileURLToPath(import.meta.url));
const summary=[];
for(const candidate of JSON.parse(fs.readFileSync(join(dir,'heap-measure-search.json'),'utf8'))){
 if(!candidate.compiled)continue;
 const request=JSON.parse(fs.readFileSync(join(dir,'varied-values/examples-5/request.json'),'utf8'));
 const response=JSON.parse(fs.readFileSync(join(dir,'varied-values/examples-5/response.json'),'utf8'));
 response.code=[candidate.compiled];
 response.composed_method_code=JSON.parse(fs.readFileSync(join(dir,'../without-response.json'),'utf8')).composed_method_code;
 response.escher_results=[{name:'popBack_h0',success:true,rendered:candidate.term,error:null}];
 response.individual_codes=[`popBack_h0: ${candidate.compiled}`];
 response.validation=validateWholeMethod({request,response,taskNames:['popBack_h0']});
 response.list_environment_info='Experimental synthesis: structural next-chain measure; see heap-measure-search.json';
 fs.writeFileSync(join(dir,`heap-measure-${candidate.library}-response.json`),JSON.stringify(response,null,2));
 const input={reference:resolve('tests/recordings/popBack/reference.mjs'),className:'Node',method:'popBack',helpers:response.code,composedMethod:response.composed_method_code};
 const process=spawnSync('node',['scripts/compare_with_reference.mjs'],{input:JSON.stringify(input),encoding:'utf8',timeout:15000});
 if(process.status!==0)throw Error(process.stderr);
 const comparison=JSON.parse(process.stdout);fs.writeFileSync(join(dir,`heap-measure-${candidate.library}-reference-comparison.json`),JSON.stringify(comparison,null,2));
 const row={library:candidate.library,validation:response.validation,referenceCases:comparison.cases,referenceMismatches:comparison.mismatches.length};summary.push(row);console.log(JSON.stringify(row));
}
fs.writeFileSync(join(dir,'heap-measure-validation-summary.json'),JSON.stringify(summary,null,2));
