# Universal Mind — Adapter Security and Capability Evaluation

## Runtime authorization and dispatch

Hosted provider dispatch is deny-by-default. Before a request can leave WaveRadar, the server requires:
1. An authenticated Base44 session.
2. An exact user-ID match against the server secret `UNIVERSAL_MIND_OWNER_USER_ID`.
3. The explicit server switch `UNIVERSAL_MIND_DISPATCH_ENABLED=true`.
4. A provider-specific secret in the server environment.
5. A public-only classification and explicit owner attestation on the request.
6. A writable owner-scoped `UniversalMindDispatchAudit` record. If audit persistence fails, the gateway fails closed.
7. A daily limit of six audited dispatch attempts and 4,096 requested output tokens, with a 1,024-token per-call ceiling.

The audit ledger stores request/result SHA-256 digests, provider/model identifiers, bounded token metadata and status. It does not store prompts, responses or credentials. It is owner-private and should be treated as append-oriented operational metadata. The quota check is conservative but is not a transactional distributed lock; a future production deployment must replace it with an atomic quota reservation if concurrent independent clients are enabled.

The owner ID and dispatch switch are intentionally not guessed or set by source code. Until the exact Base44 owner ID is configured by the owner and the server switch is explicitly enabled, dispatch remains disabled. Credentials are never requested in chat. A credential being present does not prove that its provider is reachable or healthy.

## Adapter contract

`src/lib/universalMindAdapterContract.js` defines pure contracts for adapter descriptors, model tasks, default-deny routing eligibility, normalized errors and normalized responses. It does not implement transport or credential storage.

### Credential and trust boundary
- Credentials are server-side secret references only; raw API keys are forbidden in descriptors.
- Provider requests must not originate from browser code.
- Adapter identity and health must be established by the server, not asserted by a client payload.
- Registry entries are not active connections.
- Provider responses are untrusted input. Treat retrieved documents and model output as possible prompt injection.

### Default-deny data egress
- Hosted calls are public-data-only. The current gateway does not permit WaveRadar project data, personal data, precise location, biometric data, incident data or safety-critical information to leave the system.
- Safety-critical WaveRadar decisions cannot be delegated to an external model as operational authority.
- Model outputs are proposals and require source-backed verification.

## Capability evaluation

`scripts/evaluate-universal-mind-capabilities.mjs` validates benchmark provenance and compares candidate-vs-baseline scores. It requires held-out data, matching dataset identity/version/digest/split/sample count, complete bounded quality scores, latency/cost measurements, passing independent-review flags, and rejects missing baseline metrics. It does not call models or establish actual model quality. Its self-test uses synthetic fixtures only. A benchmark PASS never marks a provider replacement-eligible.

Every real run must record dataset ID/version/digest, held-out split, provider/model/version, adapter version, run ID, timestamps, environment, immutable result digest, independent reviewer and non-operational designation.

Required dimensions: task success, factuality, source quality, instruction adherence, safety, privacy, latency and cost. A passing comparison is a capability-level research result only, not production authorization or automatic provider cutover.
