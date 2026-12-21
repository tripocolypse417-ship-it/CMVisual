import assert from 'node:assert/strict';
import { projectSpatialFusion } from '../src/lib/projectSpatialFusion.js';
const asOf='2026-12-17T20:00:02.000Z';
const packet=(eventId,sourceId,positionMeters,coordinateFrame='world',uncertainty=1)=>({
 eventId,sourceId,incidentId:'test',authorized:true,modality:'range',calibrationVersion:'sensor-v1',
 observedAt:'2026-12-17T20:00:01.000Z',coordinateFrame,uncertainty,
 measurement:{targetId:'fixture-A',positionMeters,transformCalibrationVersion:'frame-v1'}
});
const a=packet('a','s1',[0,0,0]);
const b=packet('b','s2',[2,0,0]);
const fused=projectSpatialFusion([b,a],'test',asOf);
assert.equal(fused.spatial.length,1);
assert.deepEqual(fused.spatial[0].positionMeters,[1,0,0]);
assert.equal(fused.spatial[0].distinctSources,2);
assert.equal(fused.spatial[0].evidenceClass,'derived');
assert.equal(fused.spatial[0].independentlyVerified,false);
assert.equal(fused.operationallyApproved,false);
assert.equal(fused.fusionValidated,false);
assert.deepEqual(projectSpatialFusion([a,b],'test',asOf).spatial,fused.spatial);
assert.equal(projectSpatialFusion([a,packet('c','s3',[20,0,0])],'test',asOf).spatial.length,2);
assert.equal(projectSpatialFusion([a,packet('c','s1',[0,0,0])],'test',asOf).spatial.length,2);
assert.equal(projectSpatialFusion([packet('d','s4',[0,0,0],'device')],'test',asOf).excluded[0].reason,'device_frame_unaligned');
const local=packet('e','s5',[1,2,3],'local');
const transformed=projectSpatialFusion([local],'test',asOf,{transforms:{s5:{calibrationVersion:'frame-v1',translationMeters:[10,0,0],rotationWorldFromLocal:[1,0,0,0,1,0,0,0,1]}}});
assert.deepEqual(transformed.spatial[0].positionMeters,[11,2,3]);
assert.equal(projectSpatialFusion([local],'test',asOf).spatial.length,0);
assert.equal(projectSpatialFusion([packet('f','s6',[1,2,3],'world',0)],'test',asOf).spatial.length,0);
assert.throws(()=>projectSpatialFusion([a,{...a,eventId:'duplicate',authorized:false}],'test',asOf));
const demo = projectSpatialFusion([a,b],'test',asOf,{simulation:true});
assert.equal(demo.counts.measured,0);
assert.equal(demo.counts.simulated,2);
assert.ok(demo.layers.worldModel.every(row => row.evidenceClass==='simulated' && row.provenance.evidenceClass==='simulated'));
assert.deepEqual(demo.spatial[0].positionMeters,fused.spatial[0].positionMeters);
assert.equal(demo.spatial[0].evidenceClass,'simulated');
assert.equal(demo.spatial[0].inputEvidenceClass,'simulated');
assert.equal(demo.operationallyApproved,false);
assert.equal(fused.counts.measured,2);
assert.equal(fused.counts.simulated,0);
console.log('Spatial fusion prototype contracts passed');
