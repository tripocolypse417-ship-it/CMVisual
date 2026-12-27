# WaveRadar Verified Development Engine

A provider-neutral, evidence-governed development control plane. It runs locally with Node.js built-ins and can be mirrored in CI. It is not a production control plane and cannot authorize field operations.

## Run

```bash
node --test waveradar-engine/test/*.test.mjs
node --input-type=module -e "import fs from 'node:fs'; import {execFileSync} from 'node:child_process'; const p=JSON.parse(fs.readFileSync('waveradar-engine/examples/project-input.example.json','utf8')); p.target_commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(); fs.writeFileSync('waveradar-engine/local-input.json',JSON.stringify(p,null,2));"
node waveradar-engine/src/cli.mjs waveradar-engine/local-input.json waveradar-engine/artifacts/project-report.json
node waveradar-engine/src/dispatch-cli.mjs waveradar-engine/artifacts/project-report.json evidence_ingestion.event_contract waveradar-engine/agents/prompts.md waveradar-engine/artifacts/agent-task.json
```

The empty example deliberately reports BLOCKED because no evidence, test-run attestations or trust anchors have been supplied. That is the correct result, not a failure of the engine.

## Architecture

- Capability graph with explicit prerequisite edges and gate definitions.
- Evidence input containing class, source, method, observation time, immutable artifact reference and digest, plus signed attestation.
- Artifact verifier re-hashes files from a bounded root and rejects traversal and symlink escape.
- Ed25519 attestation verifier checks signatures against a separately provisioned trust store and binds the signature to the exact evidence/test-run subject. An evidence record cannot reuse a valid signature for altered metadata.
- Append-only JSONL evidence ledger with a hash chain, sequence checks, single-writer lock and tamper detection; this is tamper-evident, not WORM storage or a digital signature.
- Test-run verifier requires successful exit, exact target commit, a re-hashed test artifact and a signature from a role-bound CI attestor.
- Canonical event-envelope schema is executed by a fail-closed validator for the exact JSON Schema keywords used by the v1 contract; unsupported keywords fail preflight instead of being silently ignored.
- Dependency-aware planner creates bounded tasks only for unmet gates; downstream tasks remain blocked behind unmet prerequisites.
- Task lifecycle separates implementation and independent review; acceptance requires a CI-signed test run plus a separate reviewer signature bound to the exact task, commit, test digest and review time.
- Capability proposal API permits dynamic proposals but leaves activation NOT AUTHORIZED until reviewed.
- WaveRadar-owned role contracts and prompts cover architecture, evidence, testing, implementation, validation, security, device, temporal, spatial, prediction, replay, interface, mobile, serious-game simulation, robotics and drones, research, funding, business operations, creative production and program direction.
- Deterministic dispatch-packet builder turns an eligible task into a repeatable, role-specific handoff packet with a content digest; it does not call an external model.

## Evidence semantics

SIMULATED evidence is accepted only by gates that explicitly allow it. It cannot satisfy independent spatial accuracy or calibration. MEASURED is not automatically VERIFIED: a gate also requires the specified provenance, artifact, attestation and test conditions. INDEPENDENTLY_VALIDATED requires an assessor signature whose trusted key is explicitly registered with the `independent_assessor` role and an organization different from the evidence owner. A digest proves artifact consistency, not truth or sensor accuracy. A passing software gate does not establish physical accuracy, independent ground truth, operational readiness or life-safety certification.

## WaveRadar-owned agent system

The agent team is defined and governed inside this repository. Its source of truth is `agents/roles.json`, `agents/prompts.md`, the task/result schemas, and the local dispatch, scheduler and result-verification modules. No named third-party agent platform or hosted model is a required dependency of the core.

The current implementation provides:
- A versioned role registry and provider-neutral role instructions.
- Strict task and result contracts with explicit file scope, acceptance criteria and forbidden actions.
- Deterministic dispatch packets for eligible tasks.
- Durable, append-only task leases with signed worker identity, one-time nonce replay protection, expiry and safe reassignment.
- Signed worker-result and authoritative-diff verification, exact changed-file scope checks, commit-bound CI evidence and separate reviewer identity requirements.
- Explicit boundaries preventing agents from merging, deploying, submitting, purchasing, deleting source evidence, promoting evidence or controlling physical equipment.

**Execution status:** the local engine coordinates and verifies workers; it does not yet include a continuously running in-repository language-model inference runtime. A worker may be a separately operated local process or another replaceable execution adapter. The core task, evidence, lease and acceptance contracts remain usable without that adapter. Do not describe a role definition or dispatch packet as proof that an autonomous worker is currently running.

Every worker result must include task ID, worker identity, base and head commits, scoped changed files, exact commands, exit codes, test artifact digests, evidence references and limitations.

## Durable multi-worker scheduler

`src/scheduler.mjs` provides a provider-neutral, append-only task lease coordinator:
- Requires a fresh Ed25519 worker proof bound to worker ID, requested task role, timestamp and a one-time nonce. The signing key must be registered with an organization in the trust store and authorized for the requested specialist role. A dedicated key may use that role's stable ID (for example, `contract_engineer`); a shared worker key must use `agent_worker` plus an explicit `worker_roles` allowlist. The legacy `implementation_builder` role remains valid only for the Implementation Builder. Self-declared worker names and roles are rejected.
- Rejects proof timestamps outside a five-minute freshness window and persists only a nonce digest to prevent replay.
- Atomically claims eligible tasks by exact assigned role, preventing two workers from holding the same active task lease.
- Uses short-lived, high-entropy lease tokens; only token digests are written to the ledger.
- Expires and safely reassigns abandoned work; stale workers cannot submit against a newer lease.
- Records worker proposal receipts as `AWAITING_AUTHORITATIVE_DIFF_AND_CI`, never as accepted work.
- Requires the task report to keep `operational_eligible=false` and requires all mandatory prohibited actions to be present.
- Uses the existing hash-chained JSONL ledger. The ledger is tamper-evident, not WORM or externally signed storage.

The scheduler coordinates work; it does not run arbitrary worker code, trust model output, execute tests, approve changes, merge branches or deploy. Specialist workers can be provisioned with a dedicated trust-store role ID (for example contract_engineer) or a shared agent_worker identity whose worker_roles array explicitly lists each permitted role. A shared key with no role allowlist is not authorized. The legacy implementation_builder identity remains limited to the Implementation Builder role.

CLI examples:
```sh
npm run agent:scheduler -- claim project-report.json builder-01 "Implementation Builder" agent-ledger.jsonl 900000 private-claim.json signed-worker-proof.json trust-store.json
npm run agent:scheduler -- proposal private-claim.json <64-character-proposal-sha256> agent-ledger.jsonl
npm run agent:scheduler -- release private-claim.json agent-ledger.jsonl
```
The worker proof is an Ed25519 signature over the exact subject `{worker_id, requested_role, nonce, requested_at}` plus `algorithm` and `key_id`; its public key must be provisioned in the trust store under that worker ID with role `implementation_builder` and an organization. The worker's private key must remain outside the repository and CI artifacts. Keep the claim receipt private: it contains a short-lived bearer token. The ledger stores only its SHA-256 digest. A proposal receipt is not code acceptance; the authoritative diff, trusted CI evidence and independent reviewer are still mandatory. A proposal must still pass the signed authoritative-diff, exact-commit CI, artifact and independent-review gates in `agent-runtime.mjs` and `engine.mjs`.

The agent-result verifier requires a trusted worker signature keyed to the worker identity and a separate CI-signed authoritative Git diff. The diff must prove the assigned base is an ancestor of the exact head commit, and its changed-file set must exactly match the worker's report; omissions and out-of-scope files are rejected. It also rejects forbidden actions, missing test artifacts and test attestations not signed by a role-bound CI attestor. A task that is still dependency-blocked cannot be dispatched. Tasks are not dispatchable until both a base commit and explicit allowed-path scope exist. A different reviewer identity must independently rerun the relevant checks before acceptance.

## Security boundaries

The ledger can be selected through `ledger_path` in the project input; its evidence and test-run records are replayed only after the full chain verifies. A stale writer lock requires operator investigation; do not delete it while a writer may still be active.

The trust store is empty by default. Role-bound identities use public-key records with an explicit role and organization: `ci_attestor`, `implementation_builder`, `independent_reviewer` or `independent_assessor`. Public trust anchors must be provisioned through a separately reviewed process; private signing keys must never be committed. The engine does not generate trust in its own results. It performs no production writes, merge, deployment, submission, purchase, evidence deletion or equipment control.

## Multi-specialist dispatch and local model execution

Build a deterministic plan for every currently eligible specialist task:
```sh
npm run agent:team-plan -- waveradar-engine/artifacts/project-report.json waveradar-engine/agents/prompts.md waveradar-engine/artifacts/team-plan.json
```
The plan groups ready packets by specialist role and records blocked prerequisites. It does not start worker execution. Output files are created exclusively and are not overwritten.

Run one specialist against a local OpenAI-compatible inference server:
```sh
npm run agent:run-local -- waveradar-engine/artifacts/project-report.json evidence_ingestion.event_contract waveradar-engine/agents/prompts.md http://127.0.0.1:1234 local-model-name waveradar-engine/artifacts/contract-proposal.json
```
The adapter permits only loopback HTTP endpoints (localhost, 127.0.0.0/8 or ::1) and calls the local /v1/chat/completions route. It sends no request to a hosted provider. Configure a local inference server separately; the repository does not install or download a model.

Local model output is PROPOSAL_ONLY. The runner never executes generated code, modifies repository files, signs a worker result, reports tests as run, or accepts a proposal. A separate trusted worker process must perform any approved implementation under the task scope, produce signed artifacts and pass authoritative CI and independent review. If no local inference server is installed and running, the local runner cannot execute; the rest of the core remains usable.

npm run test:verified-engine runs the full engine, scheduler, local adapter and proposal-runner test suite.
