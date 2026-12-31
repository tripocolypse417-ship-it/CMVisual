# Universal Mind — Owner-Controlled Portability Specification

**Status:** Architecture and implementation requirements; not a claim of completed migration or production readiness.  
**Baseline:** Branch `feature/universal-mind-shared-core-v1`, commit `2b2cf774360ad9efddde335bddea102c722ba4c7` (PR #163; unmerged).  
**Decision:** Universal Mind must not require Base44, any single cloud, or any single AI provider to preserve its core data, policy, identity, or ability to be rebuilt.

## 1. Ownership objective

The owner must retain practical control of:
- source code and build/release process;
- canonical data, schemas, files, event history, and backups;
- domain names, DNS, hosting accounts, billing, and recovery channels;
- identity, authorization policy, signing/encryption keys, and secrets;
- provider/model registry, routing policy, evaluation history, and model digests;
- export, migration, restore, and shutdown decisions.

A vendor account is an optional deployment target, never the sole source of truth. No vendor lock-in claim is considered resolved merely because source code is visible in Git.

## 2. Current evidence-based baseline

The current PR #163 implementation is a useful owner-private foundation, but it is not vendor-independent:
- Server functions import `@base44/sdk`.
- Authentication uses Base44 request identity and `auth.me()`.
- Persistent entities use Base44 entity APIs and Base44 RLS.
- Provider credentials are supplied through Base44 server-side environment secrets.
- Owner authorization compares the authenticated identity to `UNIVERSAL_MIND_OWNER_USER_ID`.
- The PR description itself lists deployment, entity provisioning, live RLS/auth behavior, backups, retention, export controls, and production-scale quota reservation as outstanding.

Therefore: **Base44 is currently a hard runtime and data dependency for the PR #163 implementation.** This spec does not assert that the dependency has already been removed. The separate WaveRadar repository README also documents Base44 SDK dependencies in its application; do not conflate WaveRadar's existing application with a separately deployable Universal Mind service.

## 3. Target architecture and trust boundaries

Keep the following components behind stable, documented interfaces:

1. **Core domain:** workspace, membership, role grants, task state machine, memory records, event envelope, provider registry, policy decisions, audit records.
2. **Identity adapter:** OIDC/OAuth2-compatible authentication. Authorization is enforced by the Universal Mind backend, not trusted to a frontend or hosting vendor's UI.
3. **Persistence adapter:** PostgreSQL as the canonical transactional store; schema migrations checked into source control. Use transactions and constraints for membership, invitations, quota reservations, and audit sequencing.
4. **Blob adapter:** S3-compatible object storage with documented object keys, checksums, retention, and export. Keep small structured records in PostgreSQL.
5. **Provider adapter:** provider-neutral request/response contracts. Each adapter is replaceable and has explicit egress policy, timeout, quota, model identity, digest, and health state.
6. **Interface clients:** web, Android, desktop, and automation clients call the same versioned backend API. No client stores canonical state.
7. **Operations:** containerized deployment, infrastructure configuration, health checks, structured redacted logs, backup/restore, and disaster-recovery runbooks.

The Universal Mind core must remain usable in a single-node owner-operated deployment. Horizontal scaling is optional and must not be required for initial correctness.

## 4. Canonical data and portability contract

- Canonical records are stored in documented, versioned schemas.
- Export supports JSON Lines for structured records and original bytes for blobs, accompanied by a manifest containing schema versions, record counts, checksums, and export timestamp.
- Import validates the manifest, checksums, schema compatibility, ownership, and referential integrity before committing.
- Every migration is repeatable or has a documented rollback. Never silently discard unknown fields.
- Event history is append-only at the application boundary; corrections are new events referencing the superseded event.
- Backups are encrypted, owner-controlled, and tested by restoration—not merely by checking that a backup file exists.
- A complete owner export must not depend on a vendor API remaining available after account closure. Test this with an offline export artifact.

## 5. Security and owner control

- Exactly one immutable owner principal is established during bootstrap. The owner cannot be granted or replaced through an ordinary invite or collaborator role.
- Separate authentication from authorization. Every backend request checks workspace, principal, role, resource scope, and action.
- Default-deny access. Owner-private memory, provider credentials, billing, signing keys, and restricted WaveRadar evidence are excluded from collaborator scopes by default.
- No shared universal invite code. Invitations are scoped, single-use, email-bound, expiring, revocable, hashed at rest, and redeemed atomically with membership creation.
- Secrets are injected at runtime from an owner-controlled secret store or encrypted deployment secret; never committed to source, sent to browser clients, or written to logs.
- Key rotation and recovery procedures are documented. Loss of a hosting account must not imply loss of encryption keys or data.
- Audit records capture actor, action, target, timestamp, policy result, and correlation ID without recording plaintext credentials, invitation tokens, or sensitive prompt bodies.
- External model egress is off by default and governed by explicit classification and owner policy.

## 6. Provider registry and model qualification

Preserve these governing requirements:
- `phase_out_decision_rule = wilson_95_lower_bound >= phase_out_threshold`
- `unqualified_output = DRAFT_ONLY_REQUIRES_REVIEW`
- `store_model_digest = true`
- Routing rule `R007`: on `model_digest_mismatch`, action `REQUIRE_REQUALIFICATION`.

Provider adapters must expose a common contract but must not erase provider-specific semantics. Store provider ID, requested model, returned model, model digest when available, adapter version, policy decision, request/result digests, timestamps, bounded usage, and evaluation reference. A provider is not "healthy" merely because credentials exist. Provider failure must not corrupt canonical data or silently route restricted content elsewhere.

## 7. Dependency policy

Every dependency must have an inventory entry containing:
- package/service and exact version or pinned digest;
- purpose and whether it is runtime-critical, build-only, or optional;
- license and commercial-use implications;
- data processed and data-egress destination;
- replacement candidate and migration/export path;
- failure behavior and whether the core remains usable without it;
- security/update owner and review date.

Prohibit:
- proprietary data formats as the only canonical copy;
- vendor-specific business logic in the domain layer;
- platform identity IDs as the only durable principal identifier;
- provider SDK types leaking into core interfaces;
- unpinned production dependencies;
- silent provider fallback for restricted data;
- required paid services without an approved budget and a viable fallback.

Use boring, widely supported formats and protocols. Prefer a small dependency surface over a large microservice estate.

## 8. Migration plan — ordered, reversible, and evidence-gated

### Phase 0 — Freeze and inventory
- Preserve PR #163 and PR #177 as unmerged drafts.
- Produce a dependency map from actual source imports, entity calls, environment variables, deployment configuration, and data schemas.
- Record the authoritative owner account and repository permissions; do not put secrets in the repository.
- Capture current schemas and export a test dataset before changing runtime behavior.

**Exit gate:** every runtime dependency and canonical data location is identified; no unverified assumption is marked complete.

### Phase 1 — Define portable contracts
- Define identity/principal, workspace authorization, persistence repository, event, blob storage, and provider interfaces.
- Add contract tests that run without Base44.
- Keep current Base44 implementation behind adapters temporarily; do not rewrite the UI or provider logic first.

**Exit gate:** core domain tests pass against in-memory test adapters and a local PostgreSQL adapter.

### Phase 2 — Build independent backend
- Implement a small owner-operated API service and PostgreSQL schema/migrations.
- Implement transactional membership/invitation redemption and atomic quota reservation.
- Implement append-only event/audit records and owner-scoped access checks.
- Add versioned export/import and backup/restore.

**Exit gate:** authorization matrix, concurrency, migration, export/import, and restore tests pass.

### Phase 3 — Dual-read/controlled migration
- Export Base44 records; verify counts, checksums, ownership, and schema mappings.
- Import into the independent store in a test environment.
- Compare canonical record sets and event ordering.
- Do not cut over writes until parity is proven and rollback is rehearsed.

**Exit gate:** zero unexplained record loss or ownership changes; restore from independent backup demonstrated.

### Phase 4 — Remove Base44 runtime dependency
- Switch clients and server functions to the independent API.
- Retain Base44 only as an optional prototype or remove it after data reconciliation and owner approval.
- Verify the full system operates with Base44 credentials unavailable and Base44 endpoints unreachable.

**Exit gate:** clean build, deploy, sign-in, owner authorization, create/read/update flows, provider policy, export, restore, and recovery all pass without Base44.

### Phase 5 — Operational resilience
- Test host migration using a second compatible environment.
- Test provider outage and provider replacement without changing canonical data.
- Test key rotation, account recovery, backup restore, and offline owner export.
- Publish a bill-of-materials and recurring cost report.

**Exit gate:** a documented, repeatable recovery exercise succeeds using owner-controlled artifacts.

## 9. Required acceptance tests

| Test | Required result |
|---|---|
| Base44 unavailable | Core API and canonical data remain usable |
| AI provider unavailable | Core memory, events, tasks, and administration remain usable |
| Provider changed | No schema/data loss; policy and qualification checks still apply |
| Full owner export | All canonical records and blobs are recoverable with checksums |
| Fresh-environment restore | System rebuilt from repository, migrations, secrets recovery, and backup |
| Unauthorized principal | Denied by backend regardless of client/UI manipulation |
| Collaborator boundary | Cannot read owner-private memory, secrets, billing, or restricted evidence |
| Concurrent invite redemption | Exactly one membership is created |
| Model digest mismatch | R007 requires requalification |
| Unqualified output | Draft only; human review required |
| Backup corruption | Detected before restore is accepted |
| Dependency audit | Every runtime-critical dependency has license, purpose, owner, and replacement plan |

## 10. Cost and deployment posture

The first target is a low-cost, single-owner deployment, not a distributed cloud platform:
- local development and tests must work without paid infrastructure;
- use PostgreSQL and container standards to preserve hosting choice;
- support local/offline development with synthetic test fixtures clearly labeled as such;
- use hosted services only when they materially improve reliability or capability;
- show recurring cost and usage limits before enabling any paid provider;
- no automatic purchase, upgrade, deployment, or external data transfer.

Do not promise "zero cost" for production hosting, domains, backups, or AI inference. The design must support a no-new-spend development path and clearly disclose unavoidable operating costs.

## 11. Definition of done

Universal Mind is **owner-controlled and portable** only when:
1. The owner controls source, accounts, keys, canonical data, and recovery channels.
2. Core services run without Base44.
3. Canonical data can be exported and restored without vendor cooperation.
4. At least one tested alternate deployment target exists.
5. Provider adapters can be replaced without rewriting core domain logic.
6. Security, authorization, concurrency, backup, and restore acceptance tests pass.
7. All remaining external dependencies, costs, and residual risks are disclosed.

Until then, status must be reported as **PORTABILITY INCOMPLETE** with specific blockers. This specification is a target and test plan, not proof that the target has been achieved.
