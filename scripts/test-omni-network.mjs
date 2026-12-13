import assert from 'node:assert/strict';
import {discoverNetworkCapabilities,collectNetworkObservation} from '../src/lib/fusion/omniNetwork.mjs';
let reads=0;
const adapter={id:'fixture',family:'wifi',probe:async()=>({available:true,authorized:true,metrics:['rssi']}),read:async()=>{reads++;return {value:-55,unit:'dBm',timestamp:1,clock:'fixture'}}};
const grant={adapterId:'fixture',family:'wifi',authorized:true,expiresAt:Date.now()+60000,metrics:['rssi']};
assert.equal((await discoverNetworkCapabilities([adapter]))[0].available,true);
for(const g of [{...grant,authorized:false},{...grant,expiresAt:0},{...grant,adapterId:'other'}])assert.equal((await collectNetworkObservation(adapter,g,'rssi')).status,'UNAVAILABLE');
assert.equal(reads,0);
assert.equal((await collectNetworkObservation(adapter,grant,'rssi')).physiologicalAttribution,'UNVERIFIED');
assert.equal(reads,1);
assert.equal((await collectNetworkObservation({...adapter,probe:async()=>({available:true,authorized:false})},grant,'rssi')).status,'UNAVAILABLE');
assert.equal(reads,1);
console.log('Synthetic network contracts passed');

for(const [kind,expected] of [['browser-estimate','DERIVED'],['direct-measurement','MEASURED'],[undefined,'UNKNOWN']]){
 const result=await collectNetworkObservation({...adapter,read:async()=>({value:-55,unit:'dBm',timestamp:1,clock:'fixture',measurementKind:kind})},grant,'rssi');
 assert.equal(result.evidenceClass,expected);
}
