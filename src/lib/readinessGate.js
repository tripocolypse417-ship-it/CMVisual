// Conservative readiness assessment. Software CI never substitutes for independent physical evidence.
export function assessWaveRadarReadiness(input={}) {
  const gates=[
    ["software_ci",input.softwareCi==="passed"],
    ["evidence_contract",input.evidenceContract==="verified"],
    ["sensor_provenance",input.sensorProvenance==="verified"],
    ["physical_ground_truth",input.physicalGroundTruth==="independently_verified"],
    ["accuracy_thresholds",input.accuracyThresholds==="passed"],
    ["independent_review",input.independentReview==="approved"]
  ];
  const details=gates.map(([name,passed])=>({name,status:passed?"PASS":"NOT_VERIFIED"}));
  const ready=details.every(g=>g.status==="PASS");
  return Object.freeze({status:ready?"GATES_SATISFIED_REVIEW_REQUIRED":"NOT_READY",operationalCertification:false,details,missing:details.filter(g=>g.status!=="PASS").map(g=>g.name),reason:ready?"documented_scope_and_external_authorization_still_required":"one_or_more_required_gates_unverified"});
}
