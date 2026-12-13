// Research-only spatial evidence planner; no operational inference.
const finite = Number.isFinite;
const validId = x => typeof x === 'string' && x.trim().length > 0;
export function omniSense(records, context) {
  if (!Array.isArray(records) || !finite(context?.now) || !finite(context?.maxAge) || context.maxAge < 0 || !validId(context.frame) || !validId(context.clock)) throw new TypeError('Invalid context');
  const accepted = [], rejected = [];
  const counts = new Map();
  for (const r of records) if (validId(r?.id)) counts.set(r.id,(counts.get(r.id)||0)+1);
  for (const r of records) {
    const ok = validId(r?.id) && counts.get(r.id)===1 && validId(r.source) && validId(r.group) && validId(r.evidenceRef) && r.authorized===true && r.calibrated===true && r.frame===context.frame && r.clock===context.clock && finite(r.time) && r.time<=context.now && context.now-r.time<=context.maxAge && ['MEASURED','DERIVED'].includes(r.evidenceClass) && Array.isArray(r.cell) && r.cell.length===3 && r.cell.every(Number.isSafeInteger) && ['occupied','free'].includes(r.observation) && r.model==='validated-cell-observation';
    if(ok) accepted.push({...r,cell:[...r.cell]}); else rejected.push({id:r?.id??null,reason:'invalid-or-unsupported-observation'});
  }
  return {accepted,rejected};
}
export function omniFusion(records, context) {
  const {accepted,rejected}=omniSense(records,context);
  const cells=new Map();
  for(const r of accepted){
    const key=r.cell.join(',');
    if(!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(r);
  }
  return {researchOnly:true, cells:[...cells.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,rs])=>{
    const states=new Set(rs.map(r=>r.observation));
    return {key,state:states.size===1?[...states][0]:'unknown',conflict:states.size>1,groups:[...new Set(rs.map(r=>r.group))].sort(),evidence:rs.map(r=>r.evidenceRef).sort(),evidenceClass:'DERIVED',independentlyVerified:false};
  }),rejected};
}
export function omniVerify(map) {
  return {operationalReady:false, conflicts:map.cells.filter(c=>c.conflict).map(c=>c.key), reason:'Research baseline; no independent physical validation'};
}
export function omniPredict() {
  return {status:'UNAVAILABLE',reason:'No calibrated temporal prediction model',operationalReady:false};
}
export function omniLearn(map, candidates=[]) {
  const known=new Map(map.cells.map(c=>[c.key,c]));
  return candidates.filter(c=>validId(c?.id)&&c.authorized===true&&c.available===true&&Array.isArray(c.cells)&&c.cells.every(validId)).map(c=>({id:c.id,priority:[...new Set(c.cells)].filter(k=>!known.has(k)||known.get(k).state==='unknown').length})).sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id));
}
