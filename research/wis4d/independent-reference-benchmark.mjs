// Synthetic negative controls only. No production imports, network or field observations.
function independentReferenceLab(){
  const checks=[],assert=(v,s)=>{if(!v)throw Error(s);checks.push(s)};
  const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
  const source={optical:{sigma:.4,group:"optical"},radio:{sigma:.8,group:"radio"},lidar:{sigma:.5,group:"lidar"}};
  const rng=seed=>{let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}};
  function noise(r,s){return s*(r()+r()+r()+r()-2)*Math.sqrt(3)}
  function estimate(obs){
    if(!Array.isArray(obs)||obs.length!==3||new Set(obs.map(o=>o.id)).size!==3||obs.some(o=>!Object.hasOwn(source,o.id)||!vector(o.position)))return null;
    const sorted=obs.slice().sort((a,b)=>a.id.localeCompare(b.id));
    if(sorted.some((a,i)=>sorted.slice(i+1).some(b=>distance(a.position,b.position)>3*Math.hypot(source[a.id].sigma,source[b.id].sigma))))return null;
    const w=sorted.map(o=>1/source[o.id].sigma**2),total=w.reduce((a,b)=>a+b,0);
    return [0,1,2].map(i=>sorted.reduce((s,o,j)=>s+o.position[i]*w[j],0)/total);
  }
  // Fixed synthetic registry, never a real authentication or calibration claim.
  function gate(candidate,ref,t){
    const deny=reason=>({state:"UNKNOWN",reason});
    if(!vector(candidate))return deny("NO_CONSENSUS");
    if(!ref)return deny("REFERENCE_MISSING");
    if(ref.source!=="fixture-external-reference"||ref.lineage!=="fixture-independent"||ref.scope!=="fictional-case"||ref.frame!=="local-enu-m"||ref.evidence!=="SIMULATED"||!vector(ref.position))return deny("REFERENCE_SCOPE_OR_LINEAGE_INVALID");
    if(!Number.isInteger(ref.capture)||!Number.isInteger(ref.received)||ref.capture!==t||ref.received<ref.capture||ref.received>t+2)return deny("REFERENCE_NOT_AVAILABLE_AT_CUTOFF");
    if(distance(candidate,ref.position)>1.5)return deny("REFERENCE_DISAGREEMENT");
    return {state:"SYNTHETIC_REFERENCE_CONSISTENT",position:candidate,referenceId:`ref:${t}`,operationalEligible:false,independentValidation:false};
  }
  const fixture={source:"fixture-external-reference",lineage:"fixture-independent",scope:"fictional-case",frame:"local-enu-m",evidence:"SIMULATED",capture:5,received:6,position:[0,0,0]};
  assert(gate([0,0,0],fixture,5).state==="SYNTHETIC_REFERENCE_CONSISTENT","valid synthetic reference");
  assert(gate([5,0,0],fixture,5).reason==="REFERENCE_DISAGREEMENT","common error rejected against reference");
  assert(gate([0,0,0],null,5).reason==="REFERENCE_MISSING","missing reference abstains");
  for(const [key,val] of [["scope","other"],["lineage","optical"],["frame","unknown"],["evidence","MEASURED"],["position",[NaN,0,0]],["source","unknown"]])assert(gate([0,0,0],{...fixture,[key]:val},5).state==="UNKNOWN",`invalid ${key} rejected`);
  for(const [capture,received] of [[4,5],[5,8],[5,4],[6,6]])assert(gate([0,0,0],{...fixture,capture,received},5).state==="UNKNOWN",`timing ${capture}/${received} rejected`);
  const rows=[];
  for(const scenario of ["nominal","shared_sensor_bias","reference_missing","reference_stale","reference_bias","all_sources_and_reference_biased"]){
    const row={scenario,frames:0,consensusEstimates:0,consensusLargeErrors:0,gatedEstimates:0,gatedLargeErrors:0,abstentionReasons:{}};
    for(const seed of [113,823,1301,2159,4421]){
      const r=rng(seed),rr=rng(seed^0x9e3779b9);
      for(let t=0;t<60;t++){
        const truth=[t*.12,3*Math.sin(t/13),1.2+.15*Math.sin(t/5)],active=t>=20;
        const bias=active&&["shared_sensor_bias","all_sources_and_reference_biased"].includes(scenario)?4:0;
        const rbias=active&&["reference_bias","all_sources_and_reference_biased"].includes(scenario)?4:0;
        const obs=Object.keys(source).map(id=>({id,position:truth.map(v=>v+noise(r,source[id].sigma)+bias)}));
        const ref=active&&scenario==="reference_missing"?null:{...fixture,capture:active&&scenario==="reference_stale"?t-1:t,received:t+1,position:truth.map(v=>v+noise(rr,.2)+rbias)};
        const c=estimate(obs),g=gate(c,ref,t);row.frames++;
        if(c){row.consensusEstimates++;if(distance(c,truth)>2)row.consensusLargeErrors++}
        if(g.state==="SYNTHETIC_REFERENCE_CONSISTENT"){row.gatedEstimates++;if(distance(g.position,truth)>2)row.gatedLargeErrors++}
        else row.abstentionReasons[g.reason]=(row.abstentionReasons[g.reason]||0)+1;
      }
    }
    row.consensusCoverage=row.consensusEstimates/row.frames;row.gatedCoverage=row.gatedEstimates/row.frames;
    row.consensusLargeErrorRateAllFrames=row.consensusLargeErrors/row.frames;row.gatedLargeErrorRateAllFrames=row.gatedLargeErrors/row.frames;
    assert(row.frames===row.gatedEstimates+Object.values(row.abstentionReasons).reduce((a,b)=>a+b,0),`${scenario} denominator conserved`);
    rows.push(row);
  }
  const shared=rows.find(r=>r.scenario==="shared_sensor_bias"),both=rows.find(r=>r.scenario==="all_sources_and_reference_biased");
  assert(shared.consensusLargeErrors>0&&shared.gatedLargeErrors===0,"independent synthetic reference detects shared bias fixture");
  assert(both.gatedLargeErrors>0,"negative control: biased reference defeats verifier");
  return {schema:"waveradar.wis.synthetic-reference.v1",evidenceClass:"SIMULATED",independentValidation:false,operationalPromotion:false,checks,rows,limitations:["Independent reference is a synthetic fixture, not independently measured or authenticated","1.5 m agreement and 2 m error thresholds are authored diagnostic values, not safety limits","No real sensor, calibration, WIS or Core integration; no actual independence inference","Shared error across reference and sensors can defeat the gate; retain this failure","Coverage and error counts reported jointly; no performance claim outside these scenarios"]};
}
console.log(JSON.stringify(independentReferenceLab(),null,2));
