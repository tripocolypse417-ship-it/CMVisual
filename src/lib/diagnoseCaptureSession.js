/**
 * Conservative diagnostics for authorized capture sessions.
 * Does not infer metric position or physical accuracy from phone IMU/GNSS.
 */
export function diagnoseCaptureSession(events, options = {}) {
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  const maxClockSkewMs = options.maxClockSkewMs ?? 2000;
  const maxGapMs = options.maxGapMs ?? 30000;
  if (![maxClockSkewMs,maxGapMs].every(v=>Number.isFinite(v)&&v>=0)) throw new RangeError('Invalid thresholds');
  const faults=[], seen=new Set(), bySource=new Map();
  for (const [index,event] of events.entries()) {
    if (!event || typeof event!=='object') { faults.push({code:'INVALID_EVENT',index});continue; }
    if (event.authorized!==true) faults.push({code:'UNAUTHORIZED',index});
    const key=event.eventId;
    if (typeof key!=='string'||!key.trim()) faults.push({code:'MISSING_EVENT_ID',index});
    else if(seen.has(key)) faults.push({code:'DUPLICATE_EVENT',index,eventId:key});
    else seen.add(key);
    if(typeof event.sourceId!=='string'||!event.sourceId.trim()){faults.push({code:'MISSING_SOURCE',index});continue;}
    const t=Date.parse(event.observedAt);
    if(!Number.isFinite(t)){faults.push({code:'INVALID_TIMESTAMP',index});continue;}
    const capture=event.capturedAt ? Date.parse(event.capturedAt):NaN;
    if(event.capturedAt && !Number.isFinite(capture)) faults.push({code:'INVALID_CAPTURE_TIMESTAMP',index});
    if(Number.isFinite(capture)&&Math.abs(capture-t)>maxClockSkewMs) faults.push({code:'CLOCK_SKEW',index,offsetMs:capture-t});
    if(!event.calibrationVersion) faults.push({code:'MISSING_CALIBRATION',index});
    if(!['world','local','device'].includes(event.coordinateFrame)) faults.push({code:'UNKNOWN_FRAME',index});
    const samples=bySource.get(event.sourceId)||[];samples.push({t,index});bySource.set(event.sourceId,samples);
  }
  for(const [sourceId,samples] of bySource) {
    samples.sort((a,b)=>a.t-b.t||a.index-b.index);
    for(let i=1;i<samples.length;i++) if(samples[i].t-samples[i-1].t>maxGapMs)
      faults.push({code:'SENSOR_GAP',sourceId,index:samples[i].index,gapMs:samples[i].t-samples[i-1].t});
  }
  const blockers=new Set(['UNAUTHORIZED','INVALID_EVENT','MISSING_EVENT_ID','DUPLICATE_EVENT','MISSING_SOURCE','INVALID_TIMESTAMP','INVALID_CAPTURE_TIMESTAMP','CLOCK_SKEW','MISSING_CALIBRATION','UNKNOWN_FRAME','SENSOR_GAP']);
  return {status:faults.some(f=>blockers.has(f.code))?'BLOCKED':'CAPTURE_CONTRACTS_PASSED',
    eventCount:events.length,sourceCount:bySource.size,faults,
    physicalAccuracyVerified:false,independentlyValidated:false,
    note:'Capture contracts alone do not establish metric accuracy or field readiness.'};
}
