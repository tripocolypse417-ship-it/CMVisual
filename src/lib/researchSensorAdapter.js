// Research-only sensor ingestion: explicit units, quality and provenance; never derives diagnoses.
import {classifyResearchEvidence} from "./wirelessMedicalEvidence.js";
const UNITS={wifi_csi:"complex_channel_sample",mmwave_radar:"radar_sample",uwb:"meters",ble:"dbm",cellular:"dbm",gnss:"degrees",respiration_motion:"breaths_per_minute",skin_temperature:"celsius",pulse_estimate:"beats_per_minute"};
export function ingestResearchSensorSample(sample,now=Date.now()){
 const gate=classifyResearchEvidence(sample,now);
 if(!gate.accepted)return {accepted:false,reason:gate.reason};
 const key=sample.kind==="wireless"?sample.modality:sample.measurement;
 if(!UNITS[key] || sample.unit!==UNITS[key])return {accepted:false,reason:"unit_mismatch"};
 if(typeof sample.sampleId!=="string"||!sample.sampleId.trim())return {accepted:false,reason:"sample_id_missing"};
 if(!Number.isFinite(sample.quality)||sample.quality<0||sample.quality>1)return {accepted:false,reason:"quality_missing"};
 if(sample.kind==="physiology" && (!Number.isFinite(sample.value)||sample.quality<0.8))return {accepted:false,reason:"physiology_quality_or_value_invalid"};
 if(sample.kind==="wireless" && !sample.hardwareModel)return {accepted:false,reason:"hardware_identity_missing"};
 return {accepted:true,sampleId:sample.sampleId,incidentId:sample.incidentId,sourceId:sample.sourceId,rawEvidenceId:sample.rawEvidenceId,kind:sample.kind,modality:key,unit:sample.unit,observedAt:sample.observedAt,quality:sample.quality,classification:gate.classification,clinicalDiagnosis:false,operationalVictimLock:false,independentlyValidated:false};
}
