import assert from 'node:assert/strict';
import {distanceMeters,selectPublicResources} from '../src/lib/wisPublicResourceSelection.mjs';
const p={lat:0,lon:179.999}, q={lat:0,lon:-179.999};
assert.ok(distanceMeters(p,q)<223);
const r={id:'public-demo',access:'PUBLIC_CATALOG',location:q,observedAt:1,expiresAt:100,locationUncertaintyM:10};
const run=(items,radius=250)=>selectPublicResources(p,radius,items,50);
assert.equal(run([r])[0].relation,'WITHIN');
assert.equal(run([r],220)[0].relation,'POSSIBLE_OVERLAP');
assert.equal(run([r],100).length,0);
for(const patch of [{access:'PRIVATE'},{expiresAt:50},{observedAt:51},{locationUncertaintyM:-1},{location:{lat:91,lon:0}}]) assert.equal(run([{...r,...patch}]).length,0);
assert.equal(run([r])[0].liveFeedVerified,false);
assert.equal(run([r])[0].authorizationVerified,false);
assert.throws(()=>run([r],Infinity));
console.log('WIS public catalog selection contract passed');

assert.equal(run([r,{...r,location:p}]).length,0);
assert.equal(run([r,{...r,id:'second'}]).length,2);
