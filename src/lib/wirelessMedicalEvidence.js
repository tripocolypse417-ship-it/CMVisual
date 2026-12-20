// Research-only wireless/physiology evidence contract; no diagnosis or victim lock.
const WIRELESS=new Set(["wifi_csi","mmwave_radar","uwb","ble","cellular","gnss"]);
const PHYSIOLOGY=new Set(["respiration_motion","skin_temperature","pulse_estimate","blood_pressure","neurological_status"]);
export function classifyResearchEvidence(record,now=Date.now()){
 if(!record||typeof record!=="object")return {accepted:false,reason:"invalid_record"};
 if(record.authorized!==true||!record.sourceId||!record.rawEvidenceId||!record.incidentId)return {accepted:false,reason:"missing_authorization_or_provenance"};
 if(!Number.isFinite(record.observedAt)||record.observedAt>now+1000||now-record.observedAt>30000)return {accepted:false,reason:"invalid_timestamp"};
 if(record.integrityStatus!=="verified")return {accepted:false,reason:"integrity_unverified"};
 if(record.kind==="wireless"&&!WIRELESS.has(record.modality))return {accepted:false,reason:"unsupported_wireless_modality"};
 if(record.kind==="physiology"&&!PHYSIOLOGY.has(record.measurement))return {accepted:false,reason:"unsupported_physiology_measurement"};
 if(!["wireless","physiology"].includes(record.kind))return {accepted:false,reason:"unsupported_kind"};
 if(record.kind==="physiology" && ["blood_pressure","neurological_status"].includes(record.measurement))return {accepted:false,reason:"clinical_validation_required"};
 if(record.kind==="physiology" && !record.referenceMethod)return {accepted:false,reason:"reference_method_missing"};
 return {accepted:true,classification:record.simulated?"simulated":"research_only",diagnosis:false,operationalVictimLock:false,independentlyClinicallyValidated:false,sourceId:record.sourceId,rawEvidenceId:record.rawEvidenceId,incidentId:record.incidentId};
}
