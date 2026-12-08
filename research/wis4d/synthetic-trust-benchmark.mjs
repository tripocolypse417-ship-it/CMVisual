// Isolated synthetic research only. No production imports or field data.
function runLab(){
 const checks=[],assert=(v,s)=>{if(!v)throw Error(s);checks.push(s)},src={A:{g:0,s:.4},A_COPY:{g:0,s:.4},B:{g:1,s:.8},C:{g:2,s:.5}};
 const keys=Object.keys(src),dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i])),canon=JSON.stringify;
 function make(seed,scenario){
  let s=seed>>>0;const r=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
  const noise=s=>s*(r()+r()+r()+r()-2)*Math.sqrt(3),truth=[],events=[];
  for(let t=0;t<60;t++){
   const pos=[t*.12,3*Math.sin(t/13),1.2+.15*Math.sin(t/5)];truth.push({t,pos});
   const commonBias=scenario==="common_mode_bias"&&t>=20?4:0;
   const optical=pos.map(v=>v+noise(.4)+commonBias+(scenario==="correlated_bias"&&t>=20?4:0));
   for(const source of keys){
    if(scenario==="dropout"&&t>=15&&t<40&&src[source].g!==0)continue;
    events.push({id:`${source}:${t}`,scope:"fictional-case",class:"SIMULATED",source,t,received:t+(scenario==="delay"&&source==="B"?12:1),pos:src[source].g===0?optical.slice():pos.map(v=>v+noise(src[source].s)+commonBias)});
   }
  }
  if(scenario==="conflict"){const e=events.find(e=>e.id==="B:10");events.push({...e,received:45,pos:[99,99,99]})}
  return {truth,events};
 }
 function snapshot(events,eventCutoff,knowledgeCutoff){
  if(!Number.isInteger(eventCutoff)||!Number.isInteger(knowledgeCutoff))throw Error("bad cutoff");
  const valid=new Map(),conflicts=new Set();let rejected=0;
  for(const e of events){
   if(!e||e.scope!=="fictional-case"||e.class!=="SIMULATED"||!Object.hasOwn(src,e.source)||!Number.isInteger(e.t)||!Number.isInteger(e.received)||e.t<0||e.received<e.t||e.id!==`${e.source}:${e.t}`||!Array.isArray(e.pos)||e.pos.length!==3||!e.pos.every(Number.isFinite)){rejected++;continue}
   if(e.t>eventCutoff||e.received>knowledgeCutoff)continue;
   const p=valid.get(e.id);
   if(p&&canon(p.pos)!==canon(e.pos)){conflicts.add(e.id);valid.delete(e.id)}
   if(!conflicts.has(e.id)&&(!p||e.received<p.received))valid.set(e.id,e);
  }
  return {selected:[...valid.values()].sort((a,b)=>a.t-b.t||a.id.localeCompare(b.id)),conflicts:[...conflicts].sort(),rejected};
 }
 function estimate(records){
  const groups=new Map();
  for(const e of records){const g=src[e.source].g;if(!groups.has(g))groups.set(g,[]);groups.get(g).push(e)}
  const reps=[];
  for(const g of [...groups.keys()].sort()){
   const list=groups.get(g).sort((a,b)=>keys.indexOf(a.source)-keys.indexOf(b.source));
   // Copies cannot increase weight; disagreements within one lineage abstain.
   if(list.some(e=>dist(e.pos,list[0].pos)>0))return {state:"UNKNOWN",reason:"LINEAGE_CONFLICT",inputs:[]};
   reps.push(list[0]);
  }
  if(reps.length<2)return {state:"UNKNOWN",reason:"INSUFFICIENT_GROUPS",inputs:[]};
  const pairs=[];
  for(let i=0;i<reps.length;i++)for(let j=i+1;j<reps.length;j++){
   const a=reps[i],b=reps[j];if(dist(a.pos,b.pos)<=3*Math.hypot(src[a.source].s,src[b.source].s))pairs.push([a,b]);
  }
  const chosen=pairs.length===3?reps:pairs.length===1?pairs[0]:null;
  if(!chosen)return {state:"UNKNOWN",reason:"AMBIGUOUS_OR_CONFLICTING",inputs:[]};
  const w=chosen.map(e=>1/src[e.source].s**2),sum=w.reduce((a,b)=>a+b,0);
  return {state:"SIMULATED_ESTIMATE",pos:[0,1,2].map(i=>chosen.reduce((s,e,j)=>s+e.pos[i]*w[j],0)/sum),inputs:chosen.map(e=>e.id),excluded:reps.filter(e=>!chosen.includes(e)).map(e=>e.id),uncertainty:"UNQUALIFIED"};
 }
 const f=make(123,"conflict"),early=snapshot(f.events,10,15),late=snapshot(f.events,10,50);
 assert(early.selected.some(e=>e.id==="B:10"),"late conflict does not erase earlier known record");
 assert(!late.selected.some(e=>e.id==="B:10")&&late.conflicts.includes("B:10"),"later conflict quarantined");
 assert(snapshot(f.events,10,10).selected.every(e=>e.received<=10),"no future receipts");
 assert(canon(snapshot(f.events,10,50))===canon(snapshot([...f.events].reverse(),10,50)),"input order invariant");
 assert(snapshot([...f.events,{...f.events[0],scope:"other"},{...f.events[0],class:"MEASURED"}],10,50).rejected===2,"scope/class rejection");
 const q=make(321,"nominal").events.filter(e=>e.t===5);
 assert(canon(estimate(q))===canon(estimate(q.filter(e=>e.source!=="A_COPY"))),"correlated copy cannot change weight");
 assert(estimate(q.filter(e=>src[e.source].g===0)).state==="UNKNOWN","single lineage abstains");
 assert(estimate(q.map(e=>e.source==="A_COPY"?{...e,pos:[99,99,99]}:e)).reason==="LINEAGE_CONFLICT","lineage disagreement abstains");
 assert(estimate([{...q[0],source:"A",id:"A:5",pos:[0,0,0]},{...q[0],source:"B",id:"B:5",pos:[100,100,100]}]).state==="UNKNOWN","cross-lineage disagreement abstains");
 const rows=[];
 for(const scenario of ["nominal","delay","dropout","correlated_bias","common_mode_bias","conflict"]){
  let sq=0,bsq=0,psq=0,pbsq=0,n=0,pn=0,bn=0,total=0,unknown=0;
  const errors=[];let overTwo=0;
  for(const seed of [91,271,812,1601,2077]){
   const {truth,events}=make(seed,scenario);
   for(const tr of truth){
    const frame=snapshot(events,tr.t,tr.t+2).selected.filter(e=>e.t===tr.t),pred=estimate(frame),base=frame.find(e=>e.source==="A");total++;
    if(base){bsq+=dist(base.pos,tr.pos)**2;bn++}
    if(pred.state==="UNKNOWN"){unknown++;continue}
    const error=dist(pred.pos,tr.pos),e=error**2;sq+=e;n++;errors.push(error);if(error>2)overTwo++;
    if(base){pn++;psq+=e;pbsq+=dist(base.pos,tr.pos)**2}
   }
  }
  errors.sort((a,b)=>a-b);
  rows.push({scenario,total,estimates:n,unknown,coverage:n/total,p95_error_sim_m:n?errors[Math.ceil(.95*n)-1]:null,estimate_error_over_2_sim_m_count:overTwo,estimate_error_over_2_sim_m_rate:n?overTwo/n:null,all_frame_large_error_rate:overTwo/total,rmse_sim_m:n?Math.sqrt(sq/n):null,optical_baseline_rmse_sim_m:bn?Math.sqrt(bsq/bn):null,paired_n:pn,paired_fusion_rmse_sim_m:pn?Math.sqrt(psq/pn):null,paired_optical_rmse_sim_m:pn?Math.sqrt(pbsq/pn):null});
 }
 assert(rows.every(r=>r.total===r.estimates+r.unknown),"coverage denominator conserved");
 const common=rows.find(r=>r.scenario==="common_mode_bias");
 assert(common.estimate_error_over_2_sim_m_count>0,"shared bias exposes limitation of sensor agreement");
 return {schema:"waveradar.wis.synthetic-benchmark.v2",evidence_class:"SIMULATED",operational_promotion:false,independent_validation:false,checks,scenario_metrics:rows,limitations:["Hand-authored trajectory and noise; not physics simulation or calibrated uncertainty","Truth excluded from estimator arguments; not independently generated","No real authentication, WIS UI, external engines or hardware","Paired RMSE is conditional on non-abstention; report coverage","Shared bias can defeat apparent independent sensor agreement; external reference required","2 m threshold is a diagnostic fixture threshold, not a safety acceptance limit","No actual victim, hazard or route predictions"]};
}
console.log(JSON.stringify(runLab(),null,2));
