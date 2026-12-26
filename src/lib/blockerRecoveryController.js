// Deterministic recovery decisions only. No device control or destructive changes.
const RULES={
 dependency_missing:{category:"AUTO_PREPARE",action:"VERIFY_LOCKFILE_AND_REPRODUCIBLE_BUILD"},
 apk_install_failed:{category:"GUIDED",action:"CHECK_PACKAGE_ID_SIGNING_AND_EXISTING_DATA"},
 permission_missing:{category:"GUIDED",action:"REQUEST_ANDROID_PERMISSION"},
 sensor_disconnected:{category:"AUTO_PREPARE",action:"DIAGNOSE_SENSOR_ADAPTER"},
 calibration_missing:{category:"GUIDED",action:"CAPTURE_INDEPENDENT_REFERENCE"},
 spatial_pose_unavailable:{category:"LIMITED_MODE",action:"DISABLE_SPATIAL_ACCURACY_CLAIMS"},
 offline:{category:"AUTO_PREPARE",action:"QUEUE_IMMUTABLE_EVIDENCE"},
 ground_truth_missing:{category:"VALIDATION_REQUIRED",action:"COLLECT_INDEPENDENT_GROUND_TRUTH"},
 independent_review_missing:{category:"VALIDATION_REQUIRED",action:"REQUEST_EXTERNAL_REVIEW"}
};
export function triageBlockers(blockers=[]){
 if(!Array.isArray(blockers))return {status:"UNKNOWN",decisions:[]};
 const decisions=blockers.map((b,i)=>{
  const rule=b&&RULES[b.code];
  return {id:String(b?.id??i),code:String(b?.code??"unknown"),category:rule?.category??"UNCLASSIFIED",action:rule?.action??"REVIEW_UNKNOWN_BLOCKER",executed:false,requiresApproval:rule?.category==="GUIDED"||rule?.category==="VALIDATION_REQUIRED"};
 });
 return {status:decisions.length?"ACTION_PLAN_ONLY":"NO_REPORTED_BLOCKERS",decisions,automaticChangesMade:0};
}
