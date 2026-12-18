import { diagnoseCaptureSession } from './diagnoseCaptureSession.js';
import { buildFusionEvidenceBundle } from './buildFusionEvidenceBundle.js';

/** Single entry point for research-only validation of an existing capture.
 * A passing result means software checks passed, not physical certification.
 */
export function validateCaptureOnce({ incidentId, asOf, packets, references = [], options = {} }) {
  if (!Array.isArray(packets) || packets.length === 0) return {
    status:'BLOCKED', reason:'NO_CAPTURE', diagnostics:null, evidence:null,
    physicalAccuracyVerified:false, fieldReady:false
  };
  const diagnostics=diagnoseCaptureSession(packets,options.diagnostics);
  if (diagnostics.status!=='CAPTURE_CONTRACTS_PASSED') return {
    status:'BLOCKED', reason:'CAPTURE_DIAGNOSTICS_FAILED', diagnostics, evidence:null,
    physicalAccuracyVerified:false, fieldReady:false
  };
  try {
    const evidence=buildFusionEvidenceBundle({incidentId,asOf,packets,references,options:options.fusion||{}});
    return {status:'SOFTWARE_CHECKS_COMPLETE',diagnostics,evidence,
      physicalAccuracyVerified:false,fieldReady:false,
      nextAction:references.length===0?'COLLECT_INDEPENDENT_REFERENCE':'INDEPENDENT_REVIEW_REQUIRED'};
  } catch (error) {
    return {status:'BLOCKED',reason:'FUSION_EVALUATION_FAILED',
      errorCode:error instanceof TypeError?'INVALID_INPUT':'EVALUATION_ERROR',
      diagnostics,evidence:null,physicalAccuracyVerified:false,fieldReady:false};
  }
}
