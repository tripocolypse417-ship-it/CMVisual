// Shared, read-only incident projection for WIS, Android HUD, and replay UI.
// Not an authorization service, immutable ledger, or operational target detector.
import {buildIncidentStatusSnapshot} from './incidentStatusSnapshot.js';
const CLASSES=new Set(['measured','derived','inferred','predicted','simulated']);
export function buildUnifiedIncidentView({incidentId,observations=[],hypotheses=[],sensors=[]}={},now=Date.now()){
 if(typeof incidentId!=='string'||!incidentId.trim()||!Array.isArray(observations))
  return Object.freeze({schema:'waveradar.unified-incident.v1',status:'INVALID_INPUT',operationallyReady:false,tracks:[],replay:[]});
 const scoped=observations.filter(o=>o&&o.incidentId===incidentId&&typeof o.eventId==='string'&&o.eventId.trim());
 const byId=new Map();
 for(const o of scoped){
  if(byId.has(o.eventId))continue;
  const evidenceClass=String(o.evidenceClass||'').toLowerCase();
  const observedAt=Number(o.observedAt);
  if(!CLASSES.has(evidenceClass)||!Number.isFinite(observedAt))continue;
  byId.set(o.eventId,Object.freeze({eventId:o.eventId,incidentId,evidenceClass,
   observedAt,sourceId:String(o.sourceId||'UNKNOWN'),integrity:'UNVERIFIED',
   independentlyValidated:false,displayOnly:true,
   coordinateFrame:typeof o.coordinateFrame==='string'?o.coordinateFrame:null}));
 }
 const replay=[...byId.values()].sort((a,b)=>a.observedAt-b.observedAt||a.eventId.localeCompare(b.eventId));
 const incident={incidentId,observations:scoped,hypotheses,sensors};
 const status=buildIncidentStatusSnapshot({incident},now);
 return Object.freeze({schema:'waveradar.unified-incident.v1',incidentId,generatedAt:now,
  status:status.readinessStatus,operationallyReady:false,operationalTargetLock:false,
  evidenceStatus:status.evidenceStatus,replay:Object.freeze(replay),tracks:Object.freeze([]),
  missing:status.readinessMissing,views:Object.freeze({wis:'RESEARCH_ONLY',android:'RESEARCH_ONLY',guardianX:'RESEARCH_ONLY'}),
  immutableLedgerConnected:false,serverAuthorizationVerified:false});
}
