import assert from "node:assert/strict";
import {planNextEvidence,assessSensorReliability} from "../src/lib/activeEvidencePlanner.js";
const sensors=[
{sourceId:"s1",modality:"thermal",authorized:true,available:true,calibrationStatus:"verified",reliability:.9,estimatedCost:1,expectedInformationGain:.8},
{sourceId:"s2",modality:"radar",authorized:false,available:true,calibrationStatus:"verified",reliability:1,estimatedCost:0,expectedInformationGain:1},
{sourceId:"s3",modality:"uwb",authorized:true,available:true,calibrationStatus:"unverified",reliability:1,estimatedCost:0,expectedInformationGain:1}
];
const result=planNextEvidence({incidentId:"test-incident",hypotheses:["A","B"],sensors});
assert.equal(result.recommendations.length,1);
assert.equal(result.recommendations[0].sourceId,"s1");
assert.equal(result.recommendations[0].requiresOperatorAuthorization,true);
assert.equal(planNextEvidence({incidentId:"i",sensors:[sensors[1]]}).status,"NO_ELIGIBLE_SENSOR");
assert.equal(assessSensorReliability([]).status,"UNKNOWN");
assert.equal(assessSensorReliability([{errorMeters:0,toleranceMeters:1}]).status,"UNKNOWN");
assert.equal(assessSensorReliability([{independentReference:true,errorMeters:1,toleranceMeters:2},{independentReference:true,errorMeters:3,toleranceMeters:2}]).reliability,.5);
console.log("Active evidence planner regression assertions passed");
