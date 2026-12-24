// Research-only decision interface. No hardware control or operational promotion.
export function recommendEvidence({basis=[],candidates=[],budget=0}={}){
 if(!Number.isFinite(budget)||budget<0||basis.length>3||candidates.length>256)throw Error('INVALID_INPUT');
 const normalize=v=>{if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw Error('INVALID_VECTOR');const n=Math.hypot(...v);if(!Number.isFinite(n)||n===0)throw Error('INVALID_NORM');return v.map(x=>x/n)};
 const orth=[];const residual=v=>{let r=normalize(v);for(let pass=0;pass<2;pass++)for(const b of orth){const d=r.reduce((s,x,i)=>s+x*b[i],0);r=r.map((x,i)=>x-d*b[i])}return r};
 for(const v of basis){const r=residual(v),n=Math.hypot(...r);if(n>1e-8)orth.push(r.map(x=>x/n))}
 const ranked=[];
 for(const c of candidates){if(c.authorized!==true||c.independenceEstablished!==true||!Number.isFinite(c.cost)||c.cost<=0||c.cost>budget)continue;const novelty=Math.hypot(...residual(c.direction))**2;if(novelty>1e-12)ranked.push({id:c.id,novelty,utility:novelty/c.cost})}
 ranked.sort((a,b)=>b.utility-a.utility||String(a.id).localeCompare(String(b.id)));
 return {evidenceClass:'SIMULATED',operationalPromotion:'PROHIBITED',rank:orth.length,recommendation:orth.length===3?null:ranked[0]??null,action:'RECOMMEND_ONLY'};
}
