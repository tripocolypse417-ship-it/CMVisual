import assert from 'node:assert/strict';
// Synthetic known-template experiment, not a physical RF or acoustic receiver.
let state=417;
const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
const noise=()=>rand()+rand()+rand()+rand()-2;
const template=Array.from({length:32},(_,i)=>Math.sin(2*Math.PI*i/8));
const energy=template.reduce((s,x)=>s+x*x,0);
const project=x=>x.reduce((s,v,i)=>s+v*template[i],0)/energy;
const rows=[];
for(const mode of ['independent','shared-noise','phase-mismatch']){
 let single=0,combined=0;
 for(let i=0;i<512;i++){
  const amplitude=rand();
  const common=template.map(()=>noise());
  const a=template.map((v,j)=>amplitude*v+noise()+(mode==='shared-noise'?common[j]:0));
  const b=template.map((v,j)=>(mode==='phase-mismatch'?-1:1)*amplitude*v+noise()+(mode==='shared-noise'?common[j]:0));
  single+=(project(a)-amplitude)**2;
  combined+=((project(a)+project(b))/2-amplitude)**2;
 }
 rows.push({mode,trials:512,singleMSE:single/512,combinedMSE:combined/512});
}
assert.ok(rows.every(r=>Number.isFinite(r.singleMSE)&&Number.isFinite(r.combinedMSE)));
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:'PROHIBITED',rows,limitations:['Known synchronized template assumed','Phase mismatch is deliberately uncorrected','No real RF or acoustic acquisition']},null,2));
