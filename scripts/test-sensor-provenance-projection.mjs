import assert from 'node:assert/strict';
import { projectAuthorizedSensorIncident } from '../src/lib/projectAuthorizedSensorIncident.js';
const packet={eventId:'evt-1',incidentId:'incident-1',sourceId:'android-1',authorized:true,
 modality:'imu',calibrationVersion:'cal-v1',observedAt:'2026-12-17T20:00:00Z',
 coordinateFrame:'device',uncertainty:0.5,measurement:{acceleration:[0,0,9.8]}};
const result=projectAuthorizedSensorIncident([packet],'incident-1','2026-12-17T20:00:01Z');
const event=result.layers.worldModel[0];
assert.equal(event.provenance.sourceId,'android-1');
assert.equal(event.provenance.eventId,'evt-1');
assert.equal(event.provenance.coordinateFrame,'device');
assert.equal(event.provenance.calibrationVersion,'cal-v1');
assert.equal(event.provenance.independentlyVerified,false);
assert.equal(event.evidenceClass,'measured');
assert.equal(event.provenance.modality,'imu');
assert.equal(event.provenance.observedAt,packet.observedAt);
assert.throws(()=>projectAuthorizedSensorIncident([packet,packet],'incident-1','2026-12-17T20:00:01Z'));
assert.throws(()=>projectAuthorizedSensorIncident([{...packet,authorized:false}],'incident-1','2026-12-17T20:00:01Z'));
console.log('Sensor provenance projection contracts passed');
