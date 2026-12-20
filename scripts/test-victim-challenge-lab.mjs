import assert from "node:assert/strict";
import {runVirtualVictimLab,challengeVictimHypothesis} from "../src/lib/victimChallengeLab.js";
const results=runVirtualVictimLab(1800000000000);
assert.equal(results.length,7);
assert.ok(results.every(x=>x.passed && x.simulated));
assert.equal(challengeVictimHypothesis([],1800000000000).lock,false);
console.log("Virtual victim lab: 7 simulated scenarios passed");
