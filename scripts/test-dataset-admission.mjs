import assert from 'node:assert/strict';
import {screenDataset} from '../src/lib/fusion/datasetAdmission.mjs';
assert.equal(screenDataset({}).status,'HOLD');
const m={id:'synthetic',version:'1',source:'fixture',license:'fixture',attribution:'fixture',referenceMethod:'fixture',units:'m',coordinateFrame:'local',sha256:'a'.repeat(64),rightsReviewed:true,authorizedScopeReviewed:true,referenceIndependent:true};
assert.equal(screenDataset(m).status,'METADATA_SCREEN_PASSED');
assert.equal(screenDataset(m).integrityVerified,false);
assert.equal(screenDataset({...m,rightsReviewed:false}).status,'HOLD');
console.log('Synthetic metadata screening tests passed.');
