import React, {useState} from 'react';
import {projectConsumers} from '../../research/all-hazards-rescue/consumer-projections.mjs';
const d={id:'d',incidentId:'demo',victimId:'training-target',type:'DISCOVER',sequence:0,clockDomain:'fixture',receivedAtMs:50};
const events=[d,{...d,id:'o',type:'OBSERVE_POSITION',sequence:1,receivedAtMs:95,evidenceRef:'synthetic-only',position:{xyz:[1,2,3],units:'m',frame:'fixture',uncertaintyM:2,observedAtMs:90,evidenceClass:'MEASURED'}},{...d,id:'l',type:'TRACK_LOST',sequence:2,receivedAtMs:110}];
export default function RescueResearch(){
 const [time,setTime]=useState(100);
 const views=projectConsumers(events,{incidentId:'demo',knowledgeAtMs:time,maxAgeMs:20,clockDomain:'fixture'});
 return <main className="min-h-screen bg-slate-950 text-slate-100 p-4"><h1 className="text-2xl font-bold">WaveRadar rescue integration</h1><p className="text-amber-300">SYNTHETIC TRAINING FIXTURE — not live sensor data or operational guidance.</p><label className="block my-4">Replay clock: {time} ms<input className="block w-full" type="range" min="40" max="150" value={time} onChange={e=>setTime(Number(e.target.value))}/></label><div className="grid gap-3 md:grid-cols-3">{Object.entries(views).map(([name,s])=><section key={name} className="rounded-xl border border-slate-700 p-4"><h2 className="uppercase font-bold">{name}</h2><p>Unresolved: {s.view.unresolved}</p><p>Reacquisition: {s.view.requiresReacquisition}</p>{s.view.victims.map(v=><div key={v.victimId}><p>{v.victimId}: {v.stage}</p><p>{v.locationStatus}</p></div>)}<p>Geometry: {s.geometryStatus}</p><p>Route: {s.routeStatus}</p></section>)}</div></main>;
}
