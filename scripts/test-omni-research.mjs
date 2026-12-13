import assert from 'node:assert/strict';
import {omniFusion,omniVerify,omniPredict,omniLearn} from '../src/lib/fusion/omniResearch.mjs';
const ctx={now:100,maxAge:20,frame:'local',clock:'aligned'};
const r={id:'a',source:'s',group:'g',evidenceRef:'raw-a',authorized:true,calibrated:true,frame:'local',clock:'aligned',time:90,evidenceClass:'MEASURED',cell:[0,0,0],observation:'occupied',model:'validated-cell-observation'};
const b={...r,id:'b',evidenceRef:'raw-b'};
assert.equal(omniFusion([r,b],ctx).cells[0].groups.length,1);
assert.equal(omniFusion([r,{...b,observation:'free'}],ctx).cells[0].state,'unknown');
assert.equal(omniFusion([r,r],ctx).cells.length,0);
for(const patch of [{authorized:false},{calibrated:false},{time:0},{clock:'other'},{evidenceClass:'SIMULATED'},{model:'RSSI'},{group:''}]){
 assert.equal(omniFusion([{...r,...patch}],ctx).cells.length,0);
}
const map=omniFusion([r],ctx);
assert.equal(omniVerify(map).operationalReady,false);
assert.equal(omniPredict().status,'UNAVAILABLE');
assert.deepEqual(omniLearn(map,[{id:'x',authorized:true,available:true,cells:['1,0,0','1,0,0']},{id:'y',authorized:false,available:true,cells:['2,0,0']}]),[{id:'x',priority:1}]);
assert.deepEqual(omniFusion([r,b],ctx),omniFusion([b,r],ctx));
console.log('Omni research contracts passed');
