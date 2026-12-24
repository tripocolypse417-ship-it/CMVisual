import assert from 'node:assert/strict';
const units={wifi_rssi:'dBm',ble_rssi:'dBm',cell_rssi:'dBm',wifi_rtt:'m',uwb_range:'m'};
export function admit(samples,{now,clock,maxAge=2000}){
 if(!Number.isFinite(now)||!clock||!Number.isFinite(maxAge)||maxAge<0)throw Error('invalid clock policy');
 const seen=new Set(),accepted=[],rejected=[];
 for(const s of samples){
 let reason=null;
 if(!s||!Object.hasOwn(units,s.kind)||units[s.kind]!==s.unit||!Number.isFinite(s.value)||typeof s.id!=='string'||!s.id||typeof s.source!=='string'||!s.source||typeof s.group!=='string'||!s.group)reason='invalid';
 else if(s.authorized!==true)reason='unauthorized';
 else if(s.clock!==clock||!Number.isFinite(s.time)||s.time>now||now-s.time>maxAge)reason='clock_or_age';
 else if(seen.has(s.id))reason='duplicate';
 else if(s.unit==='m'&&(s.value<0||!s.calibration||!Number.isFinite(s.sigma)||s.sigma<=0))reason='uncalibrated_range';
 if(reason)rejected.push({id:s?.id,reason});
 else{seen.add(s.id);accepted.push({id:s.id,source:s.source,group:s.group,kind:s.kind,unit:s.unit,value:s.value,time:s.time,clock:s.clock,calibration:s.calibration??null,sigma:Number.isFinite(s.sigma)&&s.sigma>0?s.sigma:null,evidenceClass:'UNVERIFIED_INPUT'});}
 }
 return {accepted,rejected,independentGroups:new Set(accepted.map(s=>s.group)).size,operationalPromotion:false};
}
const base={id:'a',source:'local',group:'radio1',kind:'wifi_rssi',unit:'dBm',value:-55,time:900,clock:'test',authorized:true};
const cases=[base,{...base},{...base,id:'b',authorized:false},{...base,id:'c',time:1001},{...base,id:'d',time:-2000},{...base,id:'e',clock:'other'},{...base,id:'f',kind:'wifi_rtt',unit:'m',value:2},{...base,id:'g',kind:'wifi_rtt',unit:'m',value:2,calibration:'fixture',sigma:0.5},{...base,id:'h',kind:'ble_rssi'},{...base,id:'i',unit:'m'}];
const r=admit(cases,{now:1000,clock:'test'});
assert.deepEqual(r.accepted.map(s=>s.id),['a','g','h']);
assert.deepEqual(r.rejected.map(s=>s.reason),['duplicate','unauthorized','clock_or_age','clock_or_age','clock_or_age','uncalibrated_range','invalid']);
assert.equal(r.independentGroups,1);assert.equal(r.operationalPromotion,false);
console.log(JSON.stringify({evidenceClass:'SIMULATED',cases:cases.length,passed:true,operationalPromotion:false}));
