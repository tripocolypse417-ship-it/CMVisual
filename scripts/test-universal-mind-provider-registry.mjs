import assert from 'node:assert/strict';
import {
  PROVIDER_PROFILES,
  getProviderProfile,
  selectEligibleProviders,
  REPLACEMENT_GATES,
  evaluateReplacementReadiness,
} from '../src/lib/universalMindProviderRegistry.js';

assert.ok(PROVIDER_PROFILES.length >= 10);
assert.equal(getProviderProfile('anthropic').status, 'not_connected');
assert.equal(getProviderProfile('google').status, 'not_connected');
assert.equal(getProviderProfile('qwen').status, 'candidate_local');
assert.equal(getProviderProfile('ollama').status, 'candidate_local');
assert.ok(getProviderProfile('ollama').deployment.includes('local_runtime'));
assert.equal(getProviderProfile('unknown'), null);

// No provider is routable merely because it appears in the registry.
assert.deepEqual(selectEligibleProviders({ requiredCapabilities: ['reasoning'] }), []);

// Only authenticated, enabled, healthy connections can be selected.
const connections = [
  { providerId: 'anthropic', connectionId: 'conn-a', authenticated: true, enabled: true, health: 'healthy' },
  { providerId: 'google', connectionId: 'conn-b', authenticated: true, enabled: false, health: 'healthy' },
  { providerId: 'deepseek', connectionId: 'conn-c', authenticated: true, enabled: true, health: 'degraded' },
  { providerId: 'qwen', connectionId: 'conn-d', authenticated: false, enabled: true, health: 'healthy' },
];
assert.deepEqual(
  selectEligibleProviders({ requiredCapabilities: ['reasoning', 'coding'], connections }).map(x => x.providerId),
  ['anthropic'],
);
assert.deepEqual(
  selectEligibleProviders({ requiredCapabilities: ['reasoning'], requiredDeployment: 'self_hosted', connections }),
  [],
);
assert.deepEqual(
  selectEligibleProviders({ requiredCapabilities: ['reasoning'], connections, exclude: ['anthropic'] }),
  [],
);

// Replacement must have a passing status AND a traceable evidence reference for every gate.
assert.equal(evaluateReplacementReadiness({}).status, 'BLOCKED');
const evidence = Object.fromEntries(REPLACEMENT_GATES.map(gate => [
  gate, { status: 'PASS', evidenceRef: `evidence/${gate}` },
]));
const ready = evaluateReplacementReadiness(evidence);
assert.equal(ready.ready, true);
assert.equal(ready.automaticCutoverAllowed, false);
const incomplete = { ...evidence, independent_validation: { status: 'PASS', evidenceRef: '' } };
assert.equal(evaluateReplacementReadiness(incomplete).status, 'BLOCKED');

console.log('Universal Mind provider registry tests: PASS');
