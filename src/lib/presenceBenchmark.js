/** Research-only presence scoring. No operational integration or physical validation. */
export function evaluatePresence({trials, outputs, detectorId, threshold, evidenceClass}) {
  const validId = v => typeof v === 'string' && v.trim().length > 0;
  const validScore = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  if (!validId(detectorId) || !validScore(threshold) || !['PHYSICAL','SIMULATED'].includes(evidenceClass) || !Array.isArray(trials) || !Array.isArray(outputs) || !trials.length) throw new Error('Invalid benchmark manifest');
  const seen = new Map(), byTrial = new Map();
  for (const t of trials) {
    if (!t || !validId(t.id) || seen.has(t.id) || !validId(t.truthRef) || !validId(t.environmentId) || !validId(t.sessionId) || !validId(t.condition) || typeof t.present !== 'boolean' || t.evidenceClass !== evidenceClass) throw new Error('Invalid, duplicate or mixed-evidence trial');
    seen.set(t.id,t);
  }
  for (const o of outputs) {
    if (!o || o.detectorId !== detectorId || !seen.has(o.trialId) || byTrial.has(o.trialId) || !['SCORED','UNAVAILABLE'].includes(o.status) || (o.status === 'SCORED' && !validScore(o.score)) || (o.status === 'UNAVAILABLE' && o.score != null)) throw new Error('Invalid, duplicate or mismatched detector output');
    byTrial.set(o.trialId,o);
  }
  const counts = {tp:0,fp:0,tn:0,fn:0,abstainPositive:0,abstainNegative:0};
  const byCondition = Object.create(null);
  const increment = (c,t,o) => {
    if (!o || o.status === 'UNAVAILABLE') c[t.present?'abstainPositive':'abstainNegative']++;
    else if (o.score >= threshold) c[t.present?'tp':'fp']++;
    else c[t.present?'fn':'tn']++;
  };
  for (const t of trials) {
    const o=byTrial.get(t.id);
    increment(counts,t,o);
    byCondition[t.condition] ??= {tp:0,fp:0,tn:0,fn:0,abstainPositive:0,abstainNegative:0};
    increment(byCondition[t.condition],t,o);
  }
  const ratio=(n,d)=>d===0?null:n/d;
  const summarize=c=>{
    const positives=c.tp+c.fn+c.abstainPositive, negatives=c.tn+c.fp+c.abstainNegative, total=positives+negatives;
    return {...c, positives, negatives, total, sensitivity:ratio(c.tp,positives), specificity:ratio(c.tn,negatives), precision:ratio(c.tp,c.tp+c.fp), coverage:ratio(c.tp+c.fp+c.tn+c.fn,total), falseAlertRate:ratio(c.fp,negatives), missedOrUnavailablePositiveRate:ratio(c.fn+c.abstainPositive,positives)};
  };
  return {schema:'waveradar-presence-benchmark-v1',detectorId,threshold,evidenceClass,validationStatus:'UNVALIDATED',metrics:summarize(counts),conditions:Object.fromEntries(Object.entries(byCondition).map(([key,c])=>[key,summarize(c)])),missingOutputs:trials.length-byTrial.size};
}
