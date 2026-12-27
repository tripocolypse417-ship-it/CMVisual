# WaveRadar Program-Wide Architecture and Reliability Audit
Date: 2026-12-27
Scope: repository main branch, open pull-request inventory, verified-engine and agent-system branches, and directly inspected sensing, prediction, and offline-journal modules.

## Executive assessment

**Overall: HOLD for operational use; proceed with controlled engineering consolidation.** The repository contains substantial useful foundations, but they are distributed across many unmerged and sometimes stacked branches. A green CI run proves the tested software checks passed for that commit; it does not prove the deployed application, physical sensors, spatial accuracy, prediction calibration, privacy controls, or field readiness.

This audit is a source review, not a penetration test, physical validation, independent scientific assessment, or production deployment review.

## Findings by severity

### P0 — Program integration and release integrity
- The repository has a large open-PR backlog. Multiple current workstreams are based on other unmerged branches. This creates a fragmented source of truth and makes it difficult to determine which combinations are buildable or releasable.
- PR #150 is based on the unmerged verified-engine branch (PR #148); PR #149 is also based on that branch. Neither should be represented as integrated into main.
- Establish one integration line from main, record exact parent SHAs, and bring work in by dependency order only after independent diff review and complete CI. Keep the original draft PRs intact until each is explicitly reconciled.
- Do not bulk-merge, close, rebase destructively, or delete branches as a cleanup shortcut.

### P0 — Hosted application platform coupling remains
- The main-branch package manifest still declares `@base44/sdk` and `@base44/vite-plugin`.
- `src/api/base44Client.js` constructs the application client from runtime app parameters.
- The existing dependency map identifies platform-bound authentication, entity persistence, server functions, uploads, email and model invocation. It lists multiple entities and operations that require compatible replacements.
- The agent-system work did not remove these application dependencies. Do not claim WaveRadar is fully platform-independent.
- Required overhaul: define WaveRadar-owned interfaces for identity, authorization, persistence, event transport, file/object storage, notifications and model inference; implement local-first adapters; provide export/import and migration tests; then remove the hosted SDK/plugin only after every caller has been migrated and verified.
- Preserve existing data. No destructive schema migration or live data deletion.

### P0 — Offline evidence privacy and durability
- `src/lib/offlineEventJournal.js` stores event payloads in browser IndexedDB and explicitly states that encryption-at-rest and retention controls must be supplied by deployment.
- The journal does not itself provide encrypted storage, device-bound key management, backup/recovery guarantees, server-side durable receipt verification, or a complete retention/deletion policy.
- Before storing sensitive incident, occupant, location or biometric data, implement a threat model, data minimization, encryption/key lifecycle, access control, retention policy, export/recovery tests and server-side idempotency/receipt verification.
- Until then, restrict this path to non-sensitive test data and clearly disclosed research capture.

### P0 — Prediction confidence is not calibrated probability
- `src/lib/predictionEngine.js` currently extrapolates recent motion using a two-sample velocity estimate and a fixed heuristic confidence formula based on sample count and elapsed time.
- Hazard intersection uses a geometric distance/radius heuristic. `assessEvidence` combines coverage and agreement with fixed weights.
- These outputs are useful as experimental heuristics, but they are not empirically calibrated probabilities, validated uncertainty intervals, or demonstrated predictive performance.
- Rename/display them as heuristic quality or score, not confidence/probability, until prospective independent calibration is completed. Add explicit model version, input provenance, time horizon, uncertainty, missingness, drift checks, proper scoring rules, holdout evaluation and calibration curves.
- Never use these estimates as autonomous life-safety decisions.

### P0 — Physical spatial validation remains blocked
- Existing device diagnostics report camera/GPS/motion access but no available native spatial pose/ARCore bridge. These inputs do not establish room-scale ground truth.
- Keep spatial accuracy, through-wall sensing, occupancy and victim-location capabilities BLOCKED or RESEARCH ONLY until the required sensor hardware, calibration, synchronized reference instruments and independent assessor evidence exist.
- No synthetic fixture or passing software test may satisfy a physical accuracy gate.

### P1 — Agent architecture is governed, not yet continuously executing
- PR #150 has 26 role definitions, deterministic task planning, signed worker authorization and an optional loopback-only model proposal adapter.
- All four CI workflows for head commit `55485f4112d9b26ea1cf5137f8176c57068a9a54` completed successfully.
- The local model must still be installed and started separately. The proposal runner does not execute generated code or modify the repository. No always-on local agent service or autonomous parallel execution is established by these results.
- Next engineering step: add a bounded local worker supervisor with explicit opt-in start/stop, resource ceilings, per-role permissions, task leases, crash recovery, audit logs, human approval for writes, and isolated worktrees. Keep model adapters replaceable and optional.

### P1 — Offline sync and event semantics need end-to-end proof
- The offline journal client relies on a server contract that deduplicates event IDs and acknowledges durable acceptance. That guarantee must be tested against a real owned backend, not inferred from the client helper.
- Add adversarial tests for duplicate delivery, lost acknowledgements, process termination, device reboot, partial batches, clock drift, concurrent writers, corrupted records, quota exhaustion and export/recovery.
- Preserve source timestamps, receipt timestamps, uncertainty, source identity, calibration and evidence class separately.

### P1 — Dependency and build reproducibility
- The main manifest contains a broad frontend/native dependency set; an earlier dependency issue was recorded for a Radix package version. The existence of a fix branch is not proof that the fix is integrated.
- Establish one lockfile authority, clean-install CI on supported Node versions, dependency/license/security audits, Android SDK/Gradle pinning and reproducible build artifacts.
- Avoid speculative dependency upgrades during consolidation. Remove unused packages only after static and runtime usage checks.

### P1 — Capability truth and user-facing claims
- Every feature must expose a capability state: AVAILABLE, DEGRADED, BLOCKED, RESEARCH_ONLY, SIMULATED, or NOT_TESTED, with source, timestamp, device, version and reason.
- Separate UI visualization from data availability. No placeholder, inferred or synthetic data may be presented as live sensor truth.
- Each operationally relevant panel must expose stale/offline state, provenance and uncertainty.

## Consolidation sequence

1. **Freeze the truth baseline:** tag exact main SHA, preserve all open branches, export current data/schema inventories, and publish a machine-readable PR dependency graph.
2. **Choose one integration base:** create one integration branch from main. No branch is assumed integrated because another PR depends on it.
3. **Reconcile by dependency order:** build and test portable evidence contracts first; then offline journal and server receipt semantics; then native device lifecycle; then sensor adapters and fusion; then prediction; then replay/WIS/HUD; then agent orchestration and product UI.
4. **Remove hosted platform coupling:** migrate authentication, data entities, functions, storage, notifications and model calls behind owned interfaces. Maintain backward-compatible data export and rollback.
5. **Secure the evidence plane:** encryption, authorization, provenance, clock integrity, retention, signed receipts and independent review.
6. **Calibrate prediction:** freeze model inputs/outputs and run prospective, independent evaluation before any probability/confidence claim.
7. **Prove mobile operation:** clean install, upgrade, offline capture, process kill, reboot, queue recovery, duplicate-safe sync, thermal/battery/network stress and device-specific sensor diagnostics.
8. **Integrate the user experience:** one incident data model and one source-of-truth status across command view, firefighter HUD and replay. Make the phone UI usable under stress and degraded connectivity.
9. **Release gate:** full CI, security review, data migration rehearsal, signed artifact, rollback plan, independent validation where required, and explicit owner approval. No merge or deployment is authorized by this audit.

## Acceptance gates

| Area | Required gate | Current disposition |
|---|---|---|
| Agent engine | Four PR #150 workflows pass | PASS for recorded head SHA |
| Agent runtime | Locally running, supervised worker service | NOT ESTABLISHED |
| Platform independence | No mandatory hosted SDK/plugin/service | FAIL on main |
| Evidence privacy | Encryption, access, retention, recovery | BLOCKED |
| Offline capture | Real-device restart and sync proof | NOT ESTABLISHED |
| Native spatial pose | Device bridge + independent ground truth | BLOCKED |
| Prediction calibration | Prospective independent calibration | BLOCKED |
| Fusion | Integrated, provenance-preserving, conflict-safe path | RESEARCH / NOT INTEGRATED |
| WIS/HUD | Same versioned incident state, stale-state handling | NOT ESTABLISHED |
| Operational readiness | End-to-end field validation and safety case | NOT AUTHORIZED |

## Non-negotiable controls

- No merge, deployment, submission, purchase, secret handling, destructive deletion or physical equipment control.
- No automatic evidence promotion or operational authorization.
- Keep synthetic, simulated, inferred, predicted, measured, verified and independently validated states distinct.
- Keep source artifacts and historical evidence immutable; corrections are additive and traceable.
- No mandatory third-party agent platform or hosted AI dependency in the core.
- Prefer local-first, exportable, replaceable components and zero-cost development paths.

## Immediate next work packages

1. PR graph and branch reconciliation report with base/head SHAs, overlap, dependencies and CI state.
2. Backend independence contract and complete caller inventory for auth/data/storage/functions/AI.
3. Privacy-safe offline evidence journal design and test plan.
4. Prediction output semantics correction plan (heuristic score vs calibrated probability).
5. Physical validation runbook for the currently available Android device and explicit blocked gates.
6. Integration test harness spanning event capture -> durable journal -> receipt -> replay -> command/HUD read model.

**Audit conclusion:** WaveRadar has meaningful software foundations and passing checks, but it is not yet one integrated, independently owned, physically validated emergency system. The highest-value overhaul is consolidation, ownership of the data/backend plane, privacy hardening, honest prediction semantics and real-device validation—not another layer of features.
