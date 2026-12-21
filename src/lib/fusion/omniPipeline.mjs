import {sealEvidence,verifyEvidence} from './omniVault.mjs';
import {buildSiteSnapshot} from './omniWorld.mjs';
import {projectResearchViews} from './omniReviewViews.mjs';
// Trusted ingestion and external head anchoring are required outside this module.
export async function buildResearchIncident(records,{siteId,asOf=Date.now(),baselineEnd}={}){
 if(!Array.isArray(records)||typeof siteId!=='string'||!siteId||!Number.isFinite(asOf)||!Number.isFinite(baselineEnd)||baselineEnd>=asOf)return {status:'UNAVAILABLE'};
 try{
 const scoped=records.filter(r=>r?.authorized===true&&r.siteId===siteId&&Number.isFinite(r.timestamp)&&r.timestamp<=asOf);
 const ledger=await sealEvidence(scoped);
 const snapshot=buildSiteSnapshot(ledger.entries.map(e=>e.payload),{siteId,asOf,baselineEnd});
 return {status:'RESEARCH_ONLY',ledger,snapshot,views:projectResearchViews(snapshot,ledger.head),externalAnchor:'UNAVAILABLE',operationalReady:false};
 }catch{return {status:'EVIDENCE_REJECTED',operationalReady:false};}
}
export async function replayResearchIncident(ledger,expectedHead,options){
 if(!await verifyEvidence(ledger,expectedHead))return {status:'INTEGRITY_FAILED',operationalReady:false};
 return buildResearchIncident(ledger.entries.map(e=>e.payload),options);
}
