import assert from 'node:assert/strict';
// Bounded paired differences; independent trials and predeclared bounds are prerequisites.
// Hoeffding interval, distribution-free under those assumptions.
export function pairedGain(baseline,candidate,{lower,upper,direction,alpha=0.05}={}){
 if(!Array.isArray(baseline)||!Array.isArray(candidate)||baseline.length!==candidate.length||baseline.length<30||baseline.length>100000||!Number.isFinite(lower)||!Number.isFinite(upper)||upper<=lower||!Number.isFinite(upper-lower)||!['lower','higher'].includes(direction)||!(alpha>0&&alpha<1))return {status:'HOLD'};
 let mean=0;
 for(let i=0;i<baseline.length;i++){
 const a=baseline[i],b=candidate[i];
 if(!Number.isFinite(a)||!Number.isFinite(b)||a<lower||a>upper||b<lower||b>upper)return {status:'HOLD'};
 const gain=direction==='lower'?a-b:b-a;
 mean+=(gain-mean)/(i+1);
 }
 const range=upper-lower;
 const radius=range*Math.sqrt(2*Math.log(2/alpha)/baseline.length);
 if(!Number.isFinite(mean)||!Number.isFinite(radius))return {status:'HOLD'};
 return {status:'RESEARCH_ESTIMATE',pairedTrials:baseline.length,meanGain:mean,gainInterval:[Math.max(-range,mean-radius),Math.min(range,mean+radius)],alpha,assumptions:['independent paired trials','predeclared bounds','single comparison'],operationalPromotion:false};
}
const a=Array(1000).fill(0.8),b=Array(1000).fill(0.2),o={lower:0,upper:1,direction:'lower'};
assert.ok(pairedGain(a,b,o).gainInterval[0]>0.5);
assert.ok(pairedGain(b,a,o).gainInterval[1]<-0.5);
assert.ok(pairedGain(a,a,o).gainInterval[0]<0);
assert.equal(pairedGain([1],[0],o).status,'HOLD');
assert.equal(pairedGain(a,b.slice(1),o).status,'HOLD');
assert.equal(pairedGain(a,[NaN,...b.slice(1)],o).status,'HOLD');
assert.equal(pairedGain(a,[2,...b.slice(1)],o).status,'HOLD');
console.log(JSON.stringify({evidenceClass:'SIMULATED',testsPassed:7,independentlyValidated:false,operationalPromotion:false,example:pairedGain(a,b,o)}));
