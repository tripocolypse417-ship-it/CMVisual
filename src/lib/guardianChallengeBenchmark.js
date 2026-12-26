// Offline, non-operational benchmark of candidate detection versus labeled ground truth.
// No clinical claims, live sensing, target lock, or certification.
import {challengeVictimHypothesis} from "./victimChallengeLab.js";
function score(rows,selector){
 let tp=0,fp=0,fn=0,tn=0;
 for(const row of rows){const positive=selector(row);if(positive&&row.personPresent)tp++;else if(positive)fp++;else if(row.personPresent)fn++;else tn++;}
 return {tp,fp,fn,tn,falseAlertRate:fp/(fp+tn||1),missRate:fn/(fn+tp||1)};
}
export function benchmarkGuardianChallenge(cases,{now=Date.now(),maxMissRateIncrease=0}={}){
 if(!Array.isArray(cases)||!cases.length)return {status:"INVALID_DATASET",reason:"empty_dataset"};
 if(!Number.isFinite(maxMissRateIncrease)||maxMissRateIncrease<0)return {status:"INVALID_DATASET",reason:"invalid_guardrail"};
 const ids=new Set(),rows=[];
 for(const item of cases){
  if(!item||typeof item.id!=="string"||!item.id.trim()||ids.has(item.id)||typeof item.personPresent!=="boolean"||item.groundTruthIndependent!==true||!Array.isArray(item.observations)||typeof item.baselinePositive!=="boolean")
   return {status:"INVALID_DATASET",reason:"missing_or_duplicate_independent_ground_truth"};
  ids.add(item.id);
  const result=challengeVictimHypothesis(item.observations,now);
  rows.push({id:item.id,personPresent:item.personPresent,baselinePositive:item.baselinePositive,challengePositive:result.status==="CORROBORATED_CANDIDATE",status:result.status});
 }
 const baseline=score(rows,r=>r.baselinePositive),challenge=score(rows,r=>r.challengePositive);
 const falseAlertsReduced=challenge.fp<baseline.fp;
 const missRateGuardrailPassed=challenge.missRate<=baseline.missRate+maxMissRateIncrease;
 return {status:"RESEARCH_BENCHMARK_ONLY",cases:rows.length,baseline,challenge,falseAlertsReduced,missRateGuardrailPassed,meetsResearchObjective:falseAlertsReduced&&missRateGuardrailPassed,independentlyValidated:false,operationallyReady:false,rows};
}
