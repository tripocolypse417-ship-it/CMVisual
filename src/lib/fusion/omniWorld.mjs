import {buildIncidentTimeline} from './omniHistory.mjs';
import {screenChanges} from './omniWatch.mjs';
// Read model only. Persistence, authenticated ingestion and physical validation are external requirements.
export function buildSiteSnapshot(records,{siteId,asOf,baselineEnd,requireReceiptTime=false}={}){
 if(!Number.isFinite(asOf)||!Number.isFinite(baselineEnd)||baselineEnd>=asOf)return {status:'UNAVAILABLE'};
 const timeline=buildIncidentTimeline(records,{siteId,incidentAt:baselineEnd,asOf,requireReceiptTime});
 if(timeline.status==='UNAVAILABLE')return {status:'UNAVAILABLE'};
 const changes=screenChanges(records,{siteId,baselineEnd,asOf,requireReceiptTime});
 return {siteId,asOf,status:'RESEARCH_SNAPSHOT',timeline,changes,geometry:{status:'UNKNOWN',cells:[]},predictions:{status:'UNAVAILABLE'},route:{status:'UNAVAILABLE'},cause:'UNDETERMINED',coverage:'UNVERIFIED',researchOnly:true};
}
