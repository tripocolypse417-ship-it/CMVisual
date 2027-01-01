# WaveRadar / CMVisual — Project-Wide Overhaul Execution Baseline

**Status date:** 2027-01-01  
**Scope:** Repository-wide engineering, Universal Mind, WaveRadar Core, Lebanon digital twin, WIS, Android/offline capture, evidence, prediction, validation, and release governance.

This document is an execution baseline, not a claim that the target architecture is already implemented. Each capability must retain its actual status: designed, coded, CI-tested, integrated, physically tested, independently validated, or deployed.

## Executive finding

The repository has accumulated many useful, narrowly scoped draft changes. The risk is no longer a shortage of feature concepts. The risk is integration: parallel branches and independently developed subsystems can produce a large surface area without one coherent, testable field-to-replay workflow.

The project must optimize for an end-to-end, evidence-backed workflow rather than PR count or dashboard surface area.

## Verified repository observations

- The default branch is `main`; the repository is public and owner-controlled.
- The README still presents a 2026-10-30 snapshot as current status. Treat its sensor counts and hosted-service statements as historical until refreshed against current systems.
- The app is a React/Vite/Capacitor project. Base44 SDK and Vite plugin remain runtime/build dependencies; backend portability is not complete.
- The canonical data-contract audit and multiple focused Node regression suites exist.
- Before this overhaul, the quality workflow ran only the data-contract audit and capability knowledge-graph test before lint/build. The legacy project typecheck was explicitly non-blocking due known baseline debt.
- Before this overhaul, quality and Android workflows used `npm install`, while the offline workflow used `npm ci`.
- Before this overhaul, the Android workflow requested `contents: write` and attempted to publish debug APKs as GitHub releases on pushes to `main`.
- PR #168 already documents the high-level total-system critical path. This branch converts selected governance recommendations into executable repository controls; it does not replace the remaining architecture and integration work.

## Changes in this overhaul tranche

1. One `npm run test:all` entry point executes the canonical data-contract audit and all existing data, queue, evidence, sensor lifecycle, capability, and offline journal regression suites.
2. Quality, Android, and scheduled offline workflows use `npm ci` and the same aggregate regression suite.
3. Android workflow permissions are reduced to `contents: read`.
4. Automatic debug APK release publication is removed. APKs remain short-retention workflow artifacts. A release requires a separate owner-controlled action.
5. CI concurrency prevents stale duplicate runs from consuming resources.
6. Package metadata is renamed from the inherited `base44-app` identity to `waveradar-cmvisual`; the lockfile root identity is aligned.

## Target system architecture and integration order

### 1. Portable platform core

- Stable, versioned contracts for identity, authorization, task envelopes, providers, events, evidence, and storage.
- Explicit adapters for authentication, persistence, model execution, telemetry, and external APIs.
- No business logic may depend directly on Base44 entities or server functions where a portable interface can be used.
- Provider credentials remain server-side; local and browser clients never receive provider secrets.
- Every adapter has contract tests, failure semantics, timeout limits, and capability declarations.

### 2. Universal Mind orchestration

- Provider registry with exact model ID and digest, qualification state, capability set, health, and policy scope.
- Deterministic planning separated from execution authorization.
- Parallel primary/reviewer assignments with provider identity diversity clearly distinguished from true model-lineage independence.
- Blind-first review, evidence-linked challenges, disagreement handling, and human approval.
- Persistent task lifecycle and event journal; no test-only in-memory adapter represented as production persistence.
- Unqualified outputs remain draft-only and review-required.

### 3. Collective Universal Library and Events

- One rights-aware evidence and knowledge fabric, not unrelated memory stores.
- Source, license, collection method, timestamp, integrity, retention, access scope, and provenance attached to every record.
- Append-only event semantics, atomic writes, idempotency, concurrency control, and independently protected checkpoints.
- Retrieval returns source references and confidence/uncertainty; it never silently promotes inference to fact.

### 4. Lebanon digital twin and WIS

- Lebanon is the first integrated region and the spatial backbone for downstream workflows.
- Geographic layers, building registry, source rights, temporal records, and sensor/incident events share explicit coordinate, clock, and provenance contracts.
- Rights must be approved per layer for persistence and offline caching before payload storage.
- Building and scene projections must expose missing, stale, unlicensed, uncertain, and unavailable data.
- WIS consumes the same canonical state as the map, replay, command interface, and helmet display; avoid duplicate competing state models.

### 5. Android and offline field workflow

- Device capture -> encrypted local journal -> deterministic sync queue -> server acknowledgement -> incident evidence ledger -> WIS replay.
- Keep raw sensitive sensor data local by default; sync only approved payloads and aggregates.
- Use Android Keystore-backed encryption and fail closed on missing/invalid keys.
- Preserve event IDs, capture/receipt clocks, source device identity, model/firmware/software versions, and integrity state.
- Physical device lifecycle, process death, offline restart, low storage, key loss, clock drift, and duplicate sync require hardware tests.

### 6. Fusion, prediction, and verification

- Fusion accepts only contract-valid evidence and preserves conflicts rather than selecting an unsupported winner.
- Prediction is a separately typed output with horizon, target, calibration population, uncertainty, and explicit evidence cutoff.
- No heuristic confidence or descriptive error metric may be represented as calibrated probability.
- Ground truth must be independent, time-aligned, and traceable. Synthetic fixtures validate software behavior only.
- Operational eligibility remains false until all intended-use gates pass.

### 7. Release, security, and validation

- Every PR runs the complete regression suite, lint, and production build.
- Android packaging is an artifact, not a release or deployment.
- Release publication, production data migration, merge, and deployment require separate owner approval.
- Physical validation and independent safety review remain distinct from CI.

## Critical path and acceptance gates

| Priority | Workstream | Acceptance gate |
|---|---|---|
| P0 | CI and reproducibility | Clean `npm ci`, complete test suite, lint, web build, Android debug build |
| P0 | Portable core | Auth, storage, provider, and event adapters pass contract tests without Base44 runtime assumptions |
| P0 | Offline evidence | Encrypted capture survives process death/restart; key loss fails closed; sync is idempotent |
| P0 | Lebanon data rights | Each layer has explicit source/license/persistence/offline decision; blocked layers store no feature payload |
| P1 | End-to-end field-to-WIS replay | One real device session is traceable from capture to local journal, approved sync, incident ledger, and replay |
| P1 | Universal Mind collaboration | Real authenticated providers execute; provenance is verified; reviewers challenge independently; all results persist |
| P1 | Spatial validation | Compatible ground truth and reference instrumentation; independent residual and uncertainty report |
| P2 | Prediction | Out-of-sample calibration, drift monitoring, confidence intervals, horizon-specific performance, human factors review |
| P2 | Helmet/HUD and Guardian X | Data lineage, latency, fail-safe behavior, usability, and hardware-in-loop validation |

A gate is PASS only when its acceptance evidence is attached to the exact commit, configuration, device, and test envelope. Otherwise use BLOCKED, FAIL, NOT TESTED, or NOT APPLICABLE.

## Dependency security findings — 2027-01-01

The first lockfile-backed `npm audit` inventory found **12 affected package entries: 5 high, 7 moderate, 0 critical**. The `npm audit --omit=dev` production dependency graph returned the same counts. The full machine-readable reports are retained as the `waveradar-dependency-audit` CI artifact for 14 days.

| Package | Locked version | Severity | Dependency |
|---|---:|---|---|
| `engine.io-client` | 6.6.8 | High | Transitive |
| `react-router` | 6.30.6 | High | Transitive |
| `tar` | 7.5.24 | High | Transitive |
| `ws` | 8.21.3 | High | Transitive |
| `zod` | 3.25.76 | High | Direct |
| `@isaacs/nonrecursive-glob-match` | 1.1.0 | Moderate | Transitive |
| `glob` | 14.0.9 | Moderate | Transitive |
| `minimatch` | 3.1.5 | Moderate | Transitive |
| `quill` | 1.3.7 | Moderate | Transitive |
| `react-quill` | 2.0.0 | Moderate | Direct |
| `react-router-dom` | 6.30.6 | Moderate | Direct |
| `rimraf` | 6.1.4 | Moderate | Transitive |

The npm audit output identifies major-version migration paths for some direct dependencies (notably Zod 3 to 4 and React Router 6 to 7). Do not apply `npm audit fix --force` as a blanket operation. Remediate in controlled slices: map actual runtime use, upgrade compatible transitive patches first, isolate major migrations, run the complete regression suite and Android build, and inspect behavior/security-sensitive routing and schema validation. No dependency upgrade is claimed in this tranche.

## Current explicit blockers

- Base44 remains in the application dependency graph; do not claim vendor independence.
- The aggregate suite is now wired into CI, but its execution on this branch is pending workflow results.
- Legacy project-wide typecheck remains non-blocking until baseline errors are triaged and resolved.
- CI does not test physical Android behavior, independent ground truth, model truthfulness, or emergency-use reliability.
- Lebanon data rights remain per-layer decisions; a source being publicly accessible is not blanket permission for offline persistence.
- Multiple draft PRs are stacked on different bases. Integration must be deliberate; do not merge branches merely because individual CI runs pass.
- PR #163 remains Base44-dependent and does not yet prove live authenticated multi-provider execution.
- The existing collaboration planner/reconciliation work is not a running model fleet or a durable production task/event system.

## Protected actions

This plan authorizes reversible branch work, source review, tests, and draft PR preparation. It does not authorize merging, deployment, external submission/contact, purchases, production writes, destructive migration, deletion of evidence, or exposure of secrets.
