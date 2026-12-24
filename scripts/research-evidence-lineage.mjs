import assert from 'node:assert/strict';
// Research-only lineage audit. Root identity is supplied, not authenticated.
function audit(nodes, selected){
 const byId=new Map();
 for(const n of nodes){if(!n.id||byId.has(n.id)||!Array.isArray(n.parents))throw Error('INVALID_NODE');byId.set(n.id,n);}
 const memo=new Map(),active=new Set();
 function roots(id){
  if(active.has(id))throw Error('CYCLE');
  if(memo.has(id))return memo.get(id);
  const n=byId.get(id);if(!n)throw Error('MISSING_PARENT');
  active.add(id);
  if(!n.parents.length&&n.kind!=='ROOT')throw Error('UNDECLARED_ROOT');
  if(n.parents.length&&n.kind!=='DERIVED')throw Error('INVALID_DERIVATION');
  const r=new Set(n.parents.length?n.parents.flatMap(p=>[...roots(p)]):[id]);
  active.delete(id);memo.set(id,r);return r;
 }
 for(const id of byId.keys())roots(id);
 const overlaps=[];
 for(let i=0;i<selected.length;i++)for(let j=i+1;j<selected.length;j++){
  const common=[...roots(selected[i])].filter(x=>roots(selected[j]).has(x)).sort();
  if(common.length)overlaps.push({a:selected[i],b:selected[j],common});
 }
 for(const id of selected)roots(id);
 return {overlaps,independence:'NOT_ESTABLISHED',distinctRoots:new Set(selected.flatMap(id=>[...roots(id)])).size};
}
const nodes=[{id:'a',kind:'ROOT',parents:[]},{id:'b',kind:'ROOT',parents:[]},{id:'x',kind:'DERIVED',parents:['a']},{id:'y',kind:'DERIVED',parents:['x','b']}];
const result=audit(nodes,['a','x','y']);
assert.equal(result.overlaps.length,3);assert.equal(result.distinctRoots,2);
assert.throws(()=>audit([{id:'a',kind:'DERIVED',parents:['a']}],['a']));
assert.throws(()=>audit([{id:'a',kind:'DERIVED',parents:['missing']}],['a']));
assert.throws(()=>audit([nodes[0],nodes[0]],['a']));
assert.equal(audit(nodes,['a','b']).independence,'NOT_ESTABLISHED');
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:'PROHIBITED',result},null,2));
