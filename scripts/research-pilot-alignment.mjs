import assert from 'node:assert/strict';
// Synthetic pilot-assisted polarity alignment; no live sensor acquisition.
let state=417;
const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
const noise=()=>rand()+rand()+rand()+rand()-2;
const t=Array.from({length:32},(_,i)=>Math.sin(2*Math.PI*i/8));
const energy=t.reduce((s,x)=>s+x*x,0);
const project=x=>x.reduce((s,v,i)=>s+v*t[i],0)/energy;
const rows=[];
for(const polarity of [1,-1]) {
 let raw=0,aligned=0,single=0,fallback=0;
 for(let i=0;i<512;i++){
  const amplitude=rand();
  // Separate known positive calibration pilot, not target ground truth.
  const pilot=project(t.map(v=>polarity*v+noise()));
  const a=project(t.map(v=>amplitude*v+noise()));
  const b=project(t.map(v=>polarity*amplitude*v+noise()));
  const estimate=Math.abs(pilot)<.5?(fallback++,a):(a+Math.sign(pilot)*b)/2;
  raw+=((a+b)/2-amplitude)**2;
  aligned+=(estimate-amplitude)**2;
  single+=(a-amplitude)**2;
 }
 rows.push({polarity,trials:512,rawMSE:raw/512,alignedMSE:aligned/512,singleMSE:single/512,fallback});
}
assert.ok(rows.every(r=>r.alignedMSE<r.singleMSE));
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,rows,limitations:['Known independent calibration pilot required','Only polarity inversion, not arbitrary phase or delay','No operational promotion']},null,2));
