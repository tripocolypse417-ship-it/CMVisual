/**
 * Explicit safety-case gate for experimental WaveRadar fusion.
 * CI success alone never authorizes field deployment.
 */
export function assessFieldReadiness(evidence) {
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) throw new TypeError('Invalid evidence');
  const required = [
    'softwareContractsPassed','androidBuildPassed','offlineReplayPassed',
    'sensorCalibrationVerified','clockSynchronizationVerified','physicalGroundTruthPassed',
    'repeatabilityPassed','independentLabReplicationPassed','securityPrivacyReviewPassed',
    'responderHumanFactorsPassed','agencyDeploymentAuthorization'
  ];
  const gates = required.map(id => ({
    id,
    passed: evidence[id] === true,
    reason: evidence[id] === true ? 'explicit_evidence_flag' : 'missing_or_failed_evidence'
  }));
  const allPassed=gates.every(g=>g.passed);
  // This code is a conservative checklist, NOT an accreditation authority.
  // A deployment requires an externally documented safety-case approval.
  const approval=evidence.safetyCaseApproval;
  const validApproval=approval && approval.status==='approved' &&
    typeof approval.authority==='string' && approval.authority.trim() &&
    typeof approval.recordId==='string' && approval.recordId.trim() &&
    typeof approval.approvedAt==='string' && Number.isFinite(Date.parse(approval.approvedAt));
  return {
    fieldReady: false,
    operationallyApproved: false,
    gates,
    missing:gates.filter(g=>!g.passed).map(g=>g.id),
    approvalRecorded:Boolean(validApproval),
    documentaryPrerequisitesComplete:Boolean(allPassed && validApproval),
    caveat:'Self-reported records must be independently authenticated before any operational use. This function does not certify a device.'
  };
}
