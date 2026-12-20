import {useState} from 'react';
import {buildResearchIncident,replayResearchIncident} from '../lib/fusion/omniPipeline.mjs';
export default function ResearchReview(){
 const [result,setResult]=useState(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [ledger,setLedger]=useState(null);
 const [cursor,setCursor]=useState(20);
 const options={siteId:'synthetic-demo',asOf:20,baselineEnd:5};
 async function run(replay){
 setBusy(true);setError('');
 try {
 const records=Array.from({length:12},(_,i)=>({siteId:options.siteId,authorized:true,calibrated:false,evidenceClass:'SIMULATED',timestamp:i+1,value:20+i%3,source:'synthetic-fixture',metric:'temperature',unit:'C',evidenceId:String(i)}));
 const next=replay?await replayResearchIncident(ledger,ledger.head,{...options,asOf:cursor}):await buildResearchIncident(records,options);
 setResult(next);
 if(!replay){setLedger(next.ledger??null);setCursor(20);}
 }catch{setError('Research review unavailable');}finally{setBusy(false);}
 }
 return <main className="min-h-screen bg-slate-950 text-slate-100 p-4"><h1 className="text-xl font-bold">OmniFusion research review</h1><p className="text-amber-300">Synthetic demonstration only. Not live or operationally validated.</p><div className="flex flex-wrap gap-3 my-4"><button className="border rounded p-3" disabled={busy} onClick={()=>run(false)}>Run synthetic review</button><button className="border rounded p-3" disabled={busy||!ledger} onClick={()=>run(true)}>Replay local ledger</button></div>{ledger&&<div className="border rounded p-3 my-3"><label htmlFor="replay-cursor">Synthetic replay time: {cursor}</label><input id="replay-cursor" className="block w-full" type="range" min={6} max={20} value={cursor} disabled={busy} onChange={e=>setCursor(Number(e.target.value))}/><p className="text-xs">Select a time and replay the original local ledger. No external integrity anchor.</p></div>}{error&&<p role="alert">{error}</p>}{result&&<><p>Status: {result.status}</p><p>External anchor: {result.externalAnchor??'UNAVAILABLE'}</p><section className="my-4 rounded-xl border border-cyan-900 bg-slate-900 p-4"><h2 className="font-bold text-cyan-200">WIS · Evidence timeline</h2><p className="text-xs text-amber-300">Synthetic timestamps · spatial geometry unavailable</p><svg viewBox="0 0 320 100" className="w-full" role="img" aria-label="Synthetic evidence timeline, not a spatial map"><path d="M20 70 H300" stroke="#64748b"/>{(result.views?.command?.researchRefs??[]).map((r,i)=><circle key={i} cx={20+280*r.timestamp/20} cy={70} r="4" fill="#fbbf24"><title>{r.evidenceClass} at {r.timestamp}</title></circle>)}<path d={`M${20+280*(result.views?.command?.asOf??20)/20} 20 V85`} stroke="#22d3ee" strokeDasharray="4 3"/><text x="20" y="95" fill="#94a3b8" fontSize="10">0</text><text x="280" y="95" fill="#94a3b8" fontSize="10">20</text></svg><p className="text-xs">Amber: research evidence · cyan: displayed snapshot time</p></section><div className="grid gap-3 md:grid-cols-2">{['command','helmet'].map(key=><section key={key} className="border rounded p-3 min-w-0"><h2 className="font-bold">{key==='command'?'WIS command projection':'Guardian X helmet projection'}</h2>{result.views?.[key]?<><p className="text-amber-300 text-sm">Research only · independent validation not established</p><dl className="grid grid-cols-2 gap-2 my-3 text-sm"><dt>Measured incident observations</dt><dd>{result.views[key].measuredIncidentCount??result.views[key].measuredIncidentRefs?.length??0}</dd><dt>Geometry</dt><dd>{result.views[key].geometry?.status??'UNKNOWN'}</dd><dt>Operational readiness</dt><dd>Not established</dd><dt>Research references</dt><dd>{key==='command'?result.views[key].researchRefs?.length??0:'Not projected'}</dd></dl><details><summary>Evidence provenance and snapshot</summary><pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify(result.views[key],null,2)}</pre></details></>:<p>Unavailable</p>}</section>)}</div></>}</main>;
}
