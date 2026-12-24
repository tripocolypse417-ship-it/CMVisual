import assert from 'node:assert/strict';
// Scalar covariance intersection research only. Inputs are synthetic;
// variances must be conservative for CI's theoretical guarantees to apply.
function intersect(a,b,w) {
  for (const x of [a,b]) if (!Number.isFinite(x.mean)||!Number.isFinite(x.variance)||x.variance<=0) throw new TypeError('invalid estimate');
  if (!Number.isFinite(w)||w<0||w>1) throw new TypeError('invalid weight');
  const scale=Math.min(a.variance,b.variance);
  const p=w*(scale/a.variance), q=(1-w)*(scale/b.variance);
  const sum=p+q;
  const variance=scale/sum;
  const mean=(p/sum)*a.mean+(q/sum)*b.mean;
  if (!Number.isFinite(mean)||!Number.isFinite(variance)||variance<=0) throw new RangeError('numerical limits');
  return {mean,variance};
}
const a={mean:10,variance:4}, b={mean:12,variance:4};
const shared=intersect(a,b,.5);
assert.equal(shared.mean,11);
assert.equal(shared.variance,4);
assert.deepEqual(intersect(a,b,1),a);
assert.deepEqual(intersect(a,b,0),b);
assert.throws(()=>intersect(a,{mean:1,variance:0},.5));
assert.throws(()=>intersect(a,b,NaN));
const cases=[];
for(const rho of [0,.25,.5,.75,1]){
  const actualVariance=2+2*rho;
  cases.push({correlation:rho,analyticErrorVariance:actualVariance,independenceAssumedVariance:2,intersectionVariance:shared.variance});
}
console.log(JSON.stringify({evidenceClass:'SIMULATED',method:'scalar covariance intersection',independentlyValidated:false,limitations:['Unbiased estimates with valid marginal variances assumed','Common systematic bias is not corrected','Not connected to operational fusion'],cases},null,2));
