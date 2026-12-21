import {compareFusion} from './benchmarkMetrics.mjs';
// Evaluation only: no operational admission or calibrated confidence claim.
export function evaluateFusion(baseline,fused,{maxRmse,maxP95,minSamples}){
 if(![maxRmse,maxP95].every(v=>Number.isFinite(v)&&v>=0)||!Number.isInteger(minSamples)||minSamples<1) throw new Error('Invalid research thresholds');
 const result=compareFusion(baseline,fused);
 const reasons=[];
 if(result.fused.count<minSamples) reasons.push('INSUFFICIENT_SAMPLES');
 if(result.rmseReduction<=0) reasons.push('NO_RMSE_IMPROVEMENT');
 if(result.fused.p95>result.baseline.p95) reasons.push('TAIL_ERROR_REGRESSION');
 if(result.fused.rmse>maxRmse) reasons.push('RMSE_LIMIT');
 if(result.fused.p95>maxP95) reasons.push('P95_LIMIT');
 return {...result,status:reasons.length?'HOLD':'RESEARCH_THRESHOLD_MET',reasons,operationalAcceptance:'NOT_ESTABLISHED'};
}
