# Universal Mind — Adapter Security and Capability Evaluation

## Adapter contract

`src/lib/universalMindAdapterContract.js` defines pure contracts for adapter descriptors, model tasks, default-deny routing eligibility, normalized errors and normalized responses. It does not implement transport or credential storage.

### Credential and trust boundary
- Credentials are server-side secret references only; raw API keys are forbidden in descriptors.
- Provider requests must not originate from browser code.
- Adapter identity and health must be established by the server, not asserted by a client payload.
- Registry entries are not active connections.
- Route eligibility is not dispatch authorization; the authenticated task service must re-check policy at execution time.
- Provider responses are untrusted input. Treat retrieved documents and model output as possible prompt injection.

### Default-deny data egress
- Public data can be considered for a configured external adapter under explicit public-only policy.
- Project data requires approved-project egress policy and a separately authorized adapter.
- Restricted and safety-critical data are local-only under this contract.
- Safety-critical WaveRadar decisions cannot be delegated to an external model as operational authority.
- Model outputs are proposals and require source-backed verification.

### Runtime requirements before live provider integration
1. Server-side secret manager and credential rotation.
2. Authenticated owner/admin identity and explicit provider consent.
3. Least-privilege adapter service identity.
4. Request allowlists, payload minimization, redaction and egress audit.
5. Timeouts, cancellation, bounded retries, circuit breaker and rate limits.
6. Budget enforcement and usage accounting.
7. Output size/schema validation and prompt-injection isolation.
8. Provider terms, retention, training-use, residency and licensing review.
9. Audit trail with provider/model/version, task ID, timestamps and result digest.
10. Kill switch, fallback policy and backup/restore.

## Capability evaluation

`scripts/evaluate-universal-mind-capabilities.mjs` validates benchmark provenance and compares candidate-vs-baseline scores. It does not call models or establish actual model quality.

Every real run must record dataset ID/version/digest, held-out split, provider/model/version, adapter version, run ID, timestamps, environment, immutable result digest, independent reviewer and non-operational designation.

Required dimensions: task success, factuality, source quality, instruction adherence, safety, privacy, latency and cost.

A passing comparison is a capability-level research result only. It is not production authorization or automatic provider cutover. All replacement gates in `UNIVERSAL_MIND_PROVIDER_INDEPENDENCE_ROADMAP.md` and explicit owner review still apply.
