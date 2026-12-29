import assert from 'node:assert/strict';
import { validateObservation } from '../src/lib/offlineEventJournal.js';
assert.equal(validateObservation({ incidentId: 'training-1', source: 'imu', evidenceClass: 'measured', calibrationVersion: 'v1' }), true);
assert.equal(validateObservation({ incidentId: 'training-1', source: 'demo', evidenceClass: 'simulated' }), true);
assert.throws(() => validateObservation({ incidentId: 'x', source: 'imu', evidenceClass: 'measured' }), /Calibration/);
assert.throws(() => validateObservation({ incidentId: 'x', source: 'imu', evidenceClass: 'verified' }), /Invalid/);
assert.throws(() => validateObservation({ incidentId: 'x', source: '', evidenceClass: 'simulated' }), /source/);
assert.throws(() => validateObservation({
  incidentId: 'training-1', source: 'gps', evidenceClass: 'measured',
  calibrationVersion: 'v1', payload: { location: { latitude: 37.68, longitude: -92.66 } },
}), /requires encrypted nativeEvidenceStore/);
assert.throws(() => validateObservation({
  incidentId: 'training-1', source: 'gps', evidenceClass: 'measured',
  calibrationVersion: 'v1', payload: { nested: { gnss: { latitude: 37.68, longitude: -92.66 } } },
}), /requires encrypted nativeEvidenceStore/);
assert.throws(() => validateObservation({
  incidentId: 'training-1', source: 'gps', evidenceClass: 'measured',
  calibrationVersion: 'v1', payload: { coordinates: [-92.66, 37.68] },
}), /requires encrypted nativeEvidenceStore/);
console.log('offline event validation tests passed');
