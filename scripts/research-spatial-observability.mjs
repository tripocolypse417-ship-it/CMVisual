import assert from 'node:assert/strict';
// Synthetic local linear observability screening, not global identifiability.
function rank3(rows,tol=1e-8){
 if(!Array.isArray(rows)||rows.length>1024)throw Error('INVALID_ROWS');
 const basis=[];
 for(const row of rows){
  if(!Array.isArray(row)||row.length!==3||!row.every(Number.isFinite))throw Error('INVALID_ROW');
  const norm=Math.hypot(...row);if(!norm)continue;if(!Number.isFinite(norm))throw Error('NUMERICAL_LIMIT');
  let v=row.map(x=>x/norm);
  for(let pass=0;pass<2;pass++)for(const b of basis){const dot=v.reduce((s,x,i)=>s+x*b[i],0);v=v.map((x,i)=>x-dot*b[i]);}
  const residual=Math.hypot(...v);
  if(residual>tol&&basis.length<3)basis.push(v.map(x=>x/residual));
 }
 return {rank:basis.length,dimensions:3,status:basis.length===3?'LOCALLY_FULL_RANK':'UNDERDETERMINED',independence:'NOT_ESTABLISHED'};
}
const cases=[['parallel',[[1,0,0],[2,0,0]],1],['planar',[[1,0,0],[0,1,0],[1,1,0]],2],['spatial',[[1,0,0],[0,1,0],[0,0,1]],3],['near-parallel',[[1,0,0],[1,1e-12,0]],1],['empty',[],0]];
const results=cases.map(([name,rows,expected])=>{const result=rank3(rows);assert.equal(result.rank,expected);return {name,...result}});
assert.throws(()=>rank3([[NaN,0,1]]));
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:'PROHIBITED',results,limitations:['Local normalized Jacobian rank only','Threshold and ordering affect numerical rank','Full rank does not establish accuracy or global uniqueness']},null,2));
