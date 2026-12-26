// Maps diagnostics to safe, non-destructive recovery planning; no OS/device actions.
import {triageBlockers} from "./blockerRecoveryController.js";
const map={
 "missing_dependency":"dependency_missing",
 "apk_signature_mismatch":"apk_install_failed",
 "camera_permission_denied":"permission_missing",
 "gps_permission_denied":"permission_missing",
 "native_pose_unavailable":"spatial_pose_unavailable",
 "sensor_adapter_disconnected":"sensor_disconnected",
 "calibration_required":"calibration_missing",
 "network_offline":"offline",
 "reference_missing":"ground_truth_missing",
 "external_review_missing":"independent_review_missing"
};
export function planFromDiagnostics(diagnostics=[]){
 if(!Array.isArray(diagnostics))return {status:"UNKNOWN",decisions:[],automaticChangesMade:0};
 const blockers=diagnostics.filter(d=>d && d.status==="blocked").map((d,i)=>({
   id:String(d.id??i),code:map[d.code]??"unknown",diagnosticCode:String(d.code??"unknown")
 }));
 const plan=triageBlockers(blockers);
 return {...plan,diagnosticsInspected:diagnostics.length,blockedCount:blockers.length,source:"diagnostic_snapshot",executed:false};
}
