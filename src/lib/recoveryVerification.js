// Evidence-backed recovery verification; a proposed fix never marks a blocker resolved.
import {triageBlockers} from "./blockerRecoveryController.js";
export function verifyRecovery(blockers=[],checks=[]){
 const plan=triageBlockers(blockers);
 if(!Array.isArray(checks))return {...plan,status:"UNKNOWN",verifiedResolved:0};
 const decisions=plan.decisions.map(d=>{
  const evidence=checks.filter(c=>c && c.blockerId===d.id && c.action===d.action && c.sourceId && c.evidenceId && c.observedAt && c.independentOfProposal===true);
  const passed=evidence.some(c=>c.result==="passed" && c.postconditionVerified===true);
  const failed=evidence.some(c=>c.result==="failed");
  const resolution=passed && !failed && d.category!=="VALIDATION_REQUIRED" && d.category!=="UNCLASSIFIED" ? "VERIFIED_RESOLVED":"OPEN";
  return {...d,resolution,verificationEvidenceIds:evidence.map(c=>c.evidenceId)};
 });
 return {...plan,status:"VERIFICATION_REPORT",decisions,verifiedResolved:decisions.filter(d=>d.resolution==="VERIFIED_RESOLVED").length,remainingOpen:decisions.filter(d=>d.resolution!=="VERIFIED_RESOLVED").length};
}
