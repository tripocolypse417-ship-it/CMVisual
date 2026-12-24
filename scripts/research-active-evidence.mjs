import assert from 'node:assert/strict';
// Synthetic scalar Gaussian research model. No hardware control or live ingestion.
// Information gain is conditional on a valid independent measurement model.
function rank(priorVariance, candidates, budget) {
  if (!Number.isFinite(priorVariance)||priorVariance<=0||!Number.isFinite(budget)||budget<0) throw new TypeError('invalid limits');
  return candidates.filter(c=>c.authorized===true && c.independenceEstablished===true && Number.isFinite(c.variance)&&c.variance>0 && Number.isFinite(c.cost)&&c.cost>0&&c.cost<=budget)
    .map(c=>({...c, gain:.5*(Math.log(priorVariance+c.variance)-Math.log(c.variance))}))
    .filter(c=>Number.isFinite(c.gain))
    .map(c=>({...c,utility:c.gain/c.cost}))
    .filter(c=>Number.isFinite(c.utility))
    .sort((a,b)=>b.utility-a.utility || a.id.localeCompare(b.id));
}
const candidates=[
{id:'independent-reference',variance:1,cost:2,authorized:true,independenceEstablished:true},
{id:'cheap-reference',variance:4,cost:1,authorized:true,independenceEstablished:true},
{id:'correlated-repeat',variance:.01,cost:1,authorized:true,independenceEstablished:false},
{id:'unauthorized',variance:.01,cost:1,authorized:false,independenceEstablished:true},
{id:'over-budget',variance:.01,cost:100,authorized:true,independenceEstablished:true}
];
const ranked=rank(16,candidates,2);
assert.equal(ranked.length,2);
assert.equal(ranked[0].id,'cheap-reference');
assert.ok(ranked[0].utility > ranked[1].utility);
assert.ok(ranked[1].gain > ranked[0].gain);
assert.equal(rank(16,candidates,0).length,0);
assert.throws(()=>rank(-1,candidates,2));
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,action:'RECOMMEND_ONLY',ranked},null,2));
