// Research-only scalar fusion prototype. No operational promotion.
import assert from 'node:assert/strict';
export function fuse(samples,{maxAge=100,now=0,reference=null}={}){
 const valid=samples.filter(s=>Number.isFinite(s.value)&&Number.isFinite(s.variance)&&s.variance>0&&Number.isFinite(s.time)&&s.time<=now&&now-s.time<=maxAge&&typeof s.group==='string'&&s.group.length);
 if(!valid.length)return {status:'HOLD',reason:'NO_FRESH_EVIDENCE'};
 const groups=new Map();
 for(const s of valid){if(!groups.has(s.group))groups.set(s.group,[]);groups.get(s.group).push(s);}
 const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2;};
 const values=[...groups.values()].map(g=>({value:median(g.map(s=>s.value)),variance:Math.max(...g.map(s=>s.variance))}));
 const center=median(values.map(s=>s.value));
 const accepted=values.filter(s=>Math.abs(s.value-center)<=3*Math.sqrt(s.variance));
 if(accepted.length<2)return {status:'HOLD',reason:'INSUFFICIENT_AGREEMENT'};
 const weight=accepted.reduce((a,s)=>a+1/s.variance,0);
 const estimate=accepted.reduce((a,s)=>a+s.value/s.variance,0)/weight;
 // Unknown cross-group covariance and common bias prevent calibrated confidence.
 const disagreement=Math.max(...accepted.map(s=>Math.abs(s.value-estimate)));
 const challenged=reference!==null&&Number.isFinite(reference)&&Math.abs(estimate-reference)>3*Math.sqrt(Math.max(...accepted.map(s=>s.variance)));
 return {status:challenged?'HOLD':'RESEARCH_CANDIDATE',estimate,disagreement,acceptedGroups:accepted.length,rejectedGroups:values.length-accepted.length,uncertaintyCalibrated:false,operationalPromotion:false};
}
const s=(value,group,time=0)=>({value,group,time,variance:1});
const checks=[];
function check(name,fn){fn();checks.push({name,passed:true});}
check('outlier rejection',()=>assert.equal(fuse([s(1,'a'),s(1,'b'),s(100,'c')]).estimate,1));
check('duplicate group cannot amplify',()=>assert.deepEqual(fuse([s(1,'a'),s(2,'b')]),fuse([s(1,'a'),s(1,'a'),s(2,'b')])));
check('sensor loss holds',()=>assert.equal(fuse([s(1,'a')]).status,'HOLD'));
check('stale evidence holds',()=>assert.equal(fuse([s(1,'a',-101)]).status,'HOLD'));
check('independent reference challenges bias',()=>assert.equal(fuse([s(10,'a'),s(10,'b')],{reference:0}).status,'HOLD'));
check('conflicting evidence holds',()=>assert.equal(fuse([s(0,'a'),s(100,'b')]).status,'HOLD'));
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,checks},null,2));
