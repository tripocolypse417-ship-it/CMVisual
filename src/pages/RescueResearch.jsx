import React, {useState,useEffect} from 'react';
import {assessMotion} from '../../research/all-hazards-rescue/motion-admission.mjs';
import useDeviceSensors from '../hooks/useDeviceSensors';
import {projectConsumers} from '../../research/all-hazards-rescue/consumer-projections.mjs';
const d={id:'d',incidentId:'demo',victimId:'training-target',type:'DISCOVER',sequence:0,clockDomain:'fixture',receivedAtMs:50};
const events=[d,{...d,id:'o',type:'OBSERVE_POSITION',sequence:1,receivedAtMs:95,evidenceRef:'synthetic-only',position:{xyz:[1,2,3],units:'m',frame:'fixture',uncertaintyM:2,observedAtMs:90,evidenceClass:'MEASURED'}},{...d,id:'l',type:'TRACK_LOST',sequence:2,receivedAtMs:110}];
export default function RescueResearch(){
 const [time,setTime]=useState(100);
 const [capture,setCapture]=useState(false);
 const [startedAt,setStartedAt]=useState(null);
 const [,setNow]=useState(Date.now);
 useEffect(()=>{if(!capture)return;const timer=setInterval(()=>setNow(Date.now()),250);return ()=>clearInterval(timer);},[capture]);
 const sensor=useDeviceSensors(capture);
 const motion=sensor.motion;
 const admission=assessMotion(motion,{active:capture,startedAt,now:Date.now()});
 const views=projectConsumers(events,{incidentId:'demo',knowledgeAtMs:time,maxAgeMs:20,clockDomain:'fixture'});
 return <main className="min-h-screen bg-slate-950 text-slate-100 p-4"><h1 className="text-2xl font-bold">WaveRadar rescue integration</h1><p className="text-amber-300">SYNTHETIC TRAINING FIXTURE — not live sensor data or operational guidance.</p><section className="my-4 rounded-xl border border-slate-700 p-4"><h2>Separate live device-motion channel</h2><p>Uncalibrated browser acceleration; not victim evidence or spatial position.</p><button className="border rounded px-3 py-2" onClick={()=>{const t=Date.now();setStartedAt(capture?null:t);setNow(t);setCapture(!capture);}}>{capture?"Stop motion capture":"Start motion capture"}</button>{capture && sensor.needsPermission && <button onClick={sensor.requestPermission}>Grant motion permission</button>}<p>{capture && sensor.denied?"PERMISSION DENIED":admission.status}</p>{admission.axes && <p>Device axes (m/s²): {admission.axes.map(v=>v.toFixed(2)).join(", ")} · age {admission.ageMs} ms · received {new Date(motion.timestamp).toISOString()}</p>}</section><label className="block my-4">Replay clock: {time} ms<input className="block w-full" type="range" min="40" max="150" value={time} onChange={e=>setTime(Number(e.target.value))}/></label><div className="grid gap-3 md:grid-cols-3">{Object.entries(views).map(([name,s])=><section key={name} className="rounded-xl border border-slate-700 p-4"><h2 className="uppercase font-bold">{name}</h2><p>Integrity: {s.integrityStatus}</p><p>Unresolved: {s.view.unresolved ?? 'UNKNOWN'}</p><p>Reacquisition: {s.view.requiresReacquisition ?? 'UNKNOWN'}</p>{s.view.victims.map(v=><div key={v.victimId}><p>{v.victimId}: {v.stage}</p><p>{v.locationStatus}</p></div>)}<p>Geometry: {s.geometryStatus}</p><p>Route: {s.routeStatus}</p></section>)}</div></main>;
}
