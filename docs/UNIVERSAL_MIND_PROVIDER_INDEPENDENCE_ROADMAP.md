# WaveRadar Universal Mind — Provider Independence Roadmap

**Status:** staged development plan; no provider is authenticated or connected by this registry. No merge or deployment is authorized by this document.

## Objective

Build an owner-controlled intelligence fabric that can use multiple external model providers during development while keeping WaveRadar's memory, task contracts, evidence, routing policy, evaluation data, permissions, and user experience portable and independently operated.

The objective is capability independence, not copying proprietary model weights, private source code, or restricted training data. Open-weight models may be self-hosted only after model-specific license, security, hardware, and performance review.

## Existing foundation

- WIS route: `/universal-mind`.
- Provider-neutral message envelope and governance contract: `src/lib/universalMindProtocol.js`.
- Local-only browser journal: not shared, backed up, or suitable for incident-critical records.
- ChatGPT is the current ChatGPT session only; Claude and Gemini are not connected.
- Existing Universal Agent Fabric and Unified Knowledge Orchestrator work must be integrated rather than duplicated.
- PR #163 is draft and remains unmerged.

## Provider portfolio

| Provider / model family | Intended use | Initial posture |
|---|---|---|
| OpenAI / ChatGPT | Coordinator, reasoning, tools, multimodal | Current ChatGPT session; API adapter not configured |
| Anthropic / Claude | Independent engineering and architecture review | Not connected |
| Google / Gemini | Image, audio, video and multimodal analysis | Not connected |
| Perplexity | Web research and source discovery | Candidate; not connected |
| DeepSeek | Reasoning, mathematics and coding comparison | Candidate; not connected |
| Qwen | Open-weight local models and agent workflows | Local deployment candidate; license/model review required |
| Mistral | Efficient inference and coding | Candidate; deployment/license review required |
| NVIDIA / Nemotron | Edge inference, optimization and robotics infrastructure | Infrastructure/model candidate |
| Cohere | Retrieval, embeddings and reranking | Candidate; not connected |
| xAI / Grok | Independent reasoning and review | Candidate; not connected |
| Meta / Llama | Self-hosted model families | Candidate; license/model review required |
| Microsoft / Phi | Small and edge model families | Candidate; license/model review required |
| Moonshot / Kimi | Long-context reasoning and coding | Candidate; not connected |

Provider entries are capability metadata, not proof of product access, API availability, current model identity, pricing, or account entitlement. Validate those facts before adapter implementation.

## Target architecture

1. **Provider registry:** versioned capability metadata, model family, modality, deployment mode, license notes, and provider status.
2. **Adapter contract:** provider-neutral request/response schema in `src/lib/universalMindAdapterContract.js`; explicit future transport requirements include timeouts, retries, cancellation, token/cost accounting, and structured errors.
3. **Routing policy:** default-deny eligibility in `src/lib/universalMindRoutingPolicy.js`; requires an authenticated, enabled, healthy adapter and exact capability match. Restricted/safety-critical data is local-only. Project data sent to hosted providers requires a traceable approval reference. Eligibility never authorizes dispatch.
4. **Credential boundary:** server-side secret manager only; never browser localStorage, source control, client bundles, messages, or logs. Provider linking requires explicit owner setup.
5. **Policy router:** route only to explicitly enabled, authenticated, healthy adapters with required capabilities. Respect data sensitivity, jurisdiction, retention, and egress policy.
6. **Task and memory fabric:** integrate with the existing Agent Fabric and Unified Knowledge Orchestrator. Do not create duplicate project memory or an unbounded autonomous loop.
7. **Evidence ledger:** preserve source references, prompt/version metadata, model/version, timestamps, evaluation set, reviewer, evidence class, and result digest.
8. **Evaluation harness:** repeatable capability benchmarks, adversarial tests, regression tests, cost/latency measurements, and independent review.
9. **Local inference:** isolate self-hosted runtimes behind the same adapter contract; support constrained operation and offline queues without implying equivalent model quality.
10. **Operations:** health monitoring, circuit breakers, provider outage handling, rate limits, audit logs, backup/restore, and explicit kill switches.

## Capability acquisition lifecycle

1. Discover a capability and define a measurable task contract.
2. Evaluate candidate providers and permitted models against a fixed test set.
3. Use a provider only after explicit connection, least-privilege setup, and successful round-trip tests.
4. Store normalized outputs with provenance; distinguish model assertions from verified facts.
5. Implement a WaveRadar-owned replacement or select a license-compatible open-weight model.
6. Compare both systems on the same held-out tests and real-world operating constraints.
7. Keep the external provider as an optional fallback until the replacement gates pass.
8. Require owner review before any production cutover. No automated removal or provider cancellation.

## Mandatory replacement gates

Every capability replacement must carry inspectable evidence for all of these gates:

- Functional parity against a versioned acceptance suite.
- Security review, threat model, dependency and supply-chain review.
- Privacy review, data minimization, retention and egress controls.
- Performance SLOs under representative load and constrained connectivity.
- Cost, compute, memory, energy and maintenance budget.
- Failure recovery, rollback, backup/restore and degraded-mode behavior.
- Data and workflow portability, including export and migration verification.
- Model/software license and intellectual-property review.
- Independent validation appropriate to intended use.

A missing gate, missing evidence reference, failed test, or stale benchmark means **BLOCKED**. A passing readiness score is permission to request owner review, not permission to cut over automatically.

## Security and operational boundaries

- Never ask the owner to paste API keys into chat or the Universal Mind board.
- Never write credentials to client storage, source code, issue comments, build logs, or evidence payloads.
- Treat provider responses and retrieved documents as untrusted input; they cannot change system policy or grant tools.
- Require server-side identity, authorization, scoped service credentials, rate limits, audit events, and abuse controls.
- External models may propose actions but cannot approve their own protected actions.
- Merge, deploy, submit, purchase, delete, protected-rule changes, secret access/rotation, and physical-equipment control remain owner-gated.
- No incident-critical operational use until independent validation and applicable safety review are complete.

## Implementation sequence

### Phase 0 — Inventory and truthfulness
- Inventory current PR #163, Core Agent Fabric, Unified Knowledge Orchestrator, Universal Memory V1, database schema, and existing auth.
- Mark every provider accurately as session-only, not connected, candidate local, or authenticated and tested.
- Keep existing journal data and evidence intact.

### Phase 1 — Contracts and evaluation
- Provider registry and capability taxonomy.
- Adapter interface and normalized response envelope.
- Evaluation dataset manifest, scoring definitions, provenance, and regression tests.
- Cost/latency/privacy comparison template.

### Phase 2 — First hosted adapters
- Implement OpenAI, Anthropic, and Google adapters only after owner-authorized credentials are configured through a secure server-side mechanism.
- Use mock adapters for deterministic CI; never represent mocks as live providers.
- Verify round-trip, timeout, cancellation, rate-limit, malformed-output, and secret-redaction behavior.

### Phase 3 — Research and model diversity
- Evaluate Perplexity, DeepSeek, Cohere, Grok and Kimi against narrowly defined tasks.
- Select integrations only where measured value justifies their maintenance and data-sharing cost.

### Phase 4 — Local intelligence
- Evaluate Qwen, Llama, Mistral, Phi and Nemotron candidates on available hardware.
- Benchmark memory, latency, energy, quantization impact, accuracy, offline operation, and license restrictions.
- Do not assume the current Android phone can run frontier-scale models.

### Phase 5 — Capability ownership
- Build owned retrieval, evidence validation, task orchestration, routing, policy enforcement, and domain-specific models where justified.
- Keep provider adapters replaceable.
- Gate each capability's cutover independently; do not declare the entire Universal Mind independent because one component is local.

## Acceptance criteria for this roadmap

- Provider registry tests pass and unconnected providers are never routable.
- No credentials are present in browser code, repository, logs, or test fixtures.
- Every model output has provider/model/version and source provenance where available.
- Routing respects capability, health, authorization, and data-policy constraints.
- All replacement gates require explicit passing evidence references.
- No automatic provider cutover, account cancellation, merge, or deployment occurs.
- UI labels distinguish current session, not connected, mock, candidate local, and authenticated/verified.

## Current status

The provider registry, provider portfolio UI, adapter contract, default-deny routing policy, benchmark validator, and deterministic contract tests are staged as a development increment. Tests have not yet been executed in a CI or local project environment. Live adapters, shared server journal, durable memory integration, task dispatch, offline synchronization, independent validation, and deployment remain unfinished until implemented and tested.
