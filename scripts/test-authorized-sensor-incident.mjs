import assert from 'node:assert/strict';
import { projectAuthorizedSensorIncident } from '../src/lib/projectAuthorizedSensorIncident.js';
const packet = {
  eventId: 'sensor-1', incidentId: 'exercise-1', sourceId: 'authorized-lab',
  authorized: true, modality: 'range', calibrationVersion: 'lab-v1',
  observedAt: '2026-12-17T20:00:00Z', coordinateFrame: 'local',
  uncertainty: 0.2, measurement: { distanceMeters: 2.4 }
};
const asOf = '2026-12-17T20:00:01Z';
const result = projectAuthorizedSensorIncident([packet], 'exercise-1', asOf);
assert.equal(result.layers.worldModel.length, 1);
assert.equal(result.layers.worldModel[0].evidenceClass, 'measured');
assert.equal(result.layers.worldModel[0].independentlyVerified, false);
assert.equal(result.operationallyApproved, false);
assert.equal(result.layers.worldModel[0].data.measurement.distanceMeters, 2.4);
assert.deepEqual(projectAuthorizedSensorIncident([packet], 'exercise-1', asOf), result);
assert.throws(() => projectAuthorizedSensorIncident([{...packet,authorized:false}], 'exercise-1', asOf), /authorization/i);
assert.throws(() => projectAuthorizedSensorIncident([{...packet,eventId:'sensor-2',observedAt:'2026-12-17T20:00:02Z'}], 'exercise-1', asOf), /Future/);
assert.throws(() => projectAuthorizedSensorIncident([packet,packet], 'exercise-1', asOf), /duplicate/i);
assert.throws(() => projectAuthorizedSensorIncident([{...packet,incidentId:'other'}], 'exercise-1', asOf), /Incident mismatch/);
console.log('authorized sensor incident bridge gates passed');
