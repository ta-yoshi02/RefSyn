import json,pathlib,subprocess,re,time
root=pathlib.Path.cwd(); out=pathlib.Path(__file__).resolve().parent
base_dir=out.parent
out=out/"varied-values"; out.mkdir(exist_ok=True)
base=json.loads((base_dir/'ui-request.json').read_text())
req=json.loads(json.dumps(base)); history=[]
# Each addition is a reference-generated edit specification, not a Kanon UI recording.
for length in [2,5,6,7,8,10,12,16]:
 label='addedLength'+str(length); ids=[label+'-node'+str(i) for i in range(length)]
 call=json.loads(json.dumps(base['method_calls'][0])); call.update(callLabel=label,contextSensitiveID='generated',receiverObject=ids[0],operations=[{'editType':'deleteEdge','from':ids[-2],'to':ids[-1],'label':'next'}],precondGraph={'nodes':[],'edges':[]},actualGraph={'nodes':[],'edges':[]},idMapping={})
 objects=[{'id':n,'className':'Node','fields':{'next':{'ref':ids[i+1]} if i+1<length else None,'val':[37,-11,4,103,-50,0,4,19,73,-6,200,9,-91,14,3,8][i]}} for i,n in enumerate(ids)]
 case={'callLabel':label,'contextSensitiveID':'generated','objects':objects,'values':{n+'-val':[37,-11,4,103,-50,0,4,19,73,-6,200,9,-91,14,3,8][i] for i,n in enumerate(ids)},'arguments':[]}
 req['method_calls'].append(call);req['validation']['cases'].append(case)
 d=out/('examples-'+str(len(req['method_calls']))); d.mkdir(exist_ok=True); (d/'request.json').write_text(json.dumps(req,indent=2))
 start=time.monotonic();p=subprocess.run([str(root/'target/debug/examples/run_payload'),str(d/'request.json')],capture_output=True,text=True,timeout=90); elapsed=time.monotonic()-start
 (d/'run.log').write_text(p.stdout+'\n'+p.stderr); m=re.search(r'HTTP (\d+)[^\n]*\n(\{.*)',p.stdout,re.S); assert m,p.stderr
 response=json.loads(m[2]);(d/'response.json').write_text(json.dumps(response,indent=2))
 row={'examples':len(req['method_calls']),'added_length':length,'lengths':[4,3]+[2,5,6,7,8,10,12,16][:len(req['method_calls'])-2],'elapsed_seconds':round(elapsed,3),'http':int(m[1]),'validation':response.get('validation'),'results':response.get('escher_results')}
 history.append(row); (out/'summary.json').write_text(json.dumps(history,indent=2)); print(json.dumps(row),flush=True)
