import { evaluatePresence } from '../src/lib/presenceBenchmark.js';
function tests(evaluatePresence) {
  const trials=[true,true,false,false,true,false].map((present,i)=>({id:`t${i}`,truthRef:`truth-${i}`,environmentId:'room-a',sessionId:`session-${i}`,condition:i<3?'clear':'obscured',present,evidenceClass:'SIMULATED'}));
  const detectorId='candidate-v1',threshold=.5,evidenceClass='SIMULATED';
  const outputs=[.9,.1,.8,.2].map((score,i)=>({trialId:`t${i}`,detectorId,status:'SCORED',score}));
  outputs.push({trialId:'t4',detectorId,status:'UNAVAILABLE'});
  const input={trials,outputs,detectorId,threshold,evidenceClass};
  let passed=0;
  function check(v,msg){if(!v)throw Error(msg);passed++}
  function rejects(x){try{evaluatePresence(x);return false}catch{return true}}
  const r=evaluatePresence(input),m=r.metrics;
  check(m.tp===1&&m.fp===1&&m.tn===1&&m.fn===1,'confusion matrix');
  check(m.abstainPositive===1&&m.abstainNegative===1&&r.missingOutputs===1,'missing outputs stay abstentions');
  check(m.sensitivity===1/3&&m.specificity===1/3&&m.precision===.5&&m.coverage===4/6,'denominators');
  check(r.conditions.obscured.total===3&&r.validationStatus==='UNVALIDATED','condition and status');
  check(rejects({...input,outputs:[...outputs,outputs[0]]}),'duplicate output');
  check(rejects({...input,trials:[...trials,trials[0]]}),'duplicate trial');
  check(rejects({...input,outputs:[{...outputs[0],score:null}]}),'null score');
  check(rejects({...input,outputs:[{...outputs[0],score:'0.9'}]}),'string score');
  check(rejects({...input,trials:[{...trials[0],evidenceClass:'PHYSICAL'},...trials.slice(1)]}),'mixed evidence');
  check(rejects({...input,trials:[{...trials[0],truthRef:''},...trials.slice(1)]}),'missing truth');
  check(rejects({...input,outputs:[{...outputs[0],trialId:'unknown'}]}),'unknown trial');
  check(rejects({...input,threshold:NaN}),'invalid threshold');
  check(evaluatePresence({...input,outputs:[]}).metrics.precision===null,'no predictions precision unknown');
  check(evaluatePresence({...input,trials:[trials[0]],outputs:[outputs[0]]}).metrics.specificity===null,'no negatives specificity unknown');
  check(rejects({...input,outputs:[{...outputs[0],status:'UNAVAILABLE'}]}),'unavailable cannot carry score');
  return passed;
}
console.log(`Presence benchmark: ${tests(evaluatePresence)} synthetic checks passed`);
