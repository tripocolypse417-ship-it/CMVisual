# WaveRadar Total-System Overhaul

**Status:** owner-reviewable engineering program baseline  
**Branch:** `docs/waveradar-total-system-overhaul`  
**Date:** 2026-12-29  
**Scope:** all WaveRadar-owned products, research tracks, infrastructure, evidence, validation, and commercialization work  
**Release posture:** no merge, deployment, external submission, purchase, destructive migration, or operational-life-safety claim is authorized by this document.

## 1. Mission and product boundary

WaveRadar is an evidence-governed emergency situational-awareness and decision-support system for fire/rescue and allied public-safety teams. The primary product is a reliable, offline-resilient operational information system—not a collection of disconnected demos, speculative sensors, dashboards, or AI agents.

The Lebanon, Missouri digital twin is the first permanent geographic development region and the integration backbone for WIS. It is not a disposable demo. Every capability must state what it does, what data it uses, its operating envelope, known failure modes, and the evidence required before field use.

**Operating principle:** improve responder information and decision quality without creating a new hazard, false confidence, or an unverified dependency.

## 2. Program-wide engineering rules

1. **Evidence before claims.** Use explicit states: PROPOSED, SIMULATED, MEASURED, DERIVED, INFERRED, PREDICTED, INDEPENDENTLY_VALIDATED, BLOCKED, UNKNOWN, UNAVAILABLE. A source label is not an integrity verdict; a test passing is not independent validation.
2. **Fail closed for safety.** Missing, stale, contradictory, unauthenticated, out-of-envelope, or low-integrity evidence cannot silently become an operational fact.
3. **Preserve history.** Never overwrite or relabel historical observations. Corrections are append-only, linked, and auditable.
4. **Portable core.** WaveRadar owns its domain contracts, data model, evidence ledger, routing, validation, and user workflows. Base44, cloud providers, model vendors, map vendors, and agent platforms are replaceable adapters—not mandatory system foundations.
5. **Offline-first.** Core field workflows must remain useful without WAN access. Sync is resumable, idempotent, conflict-aware, and never silently drops evidence.
6. **Human authority.** AI can propose, summarize, detect inconsistencies, and recommend verification. It cannot authorize hazardous actions, certify a scene safe, invent an occupant, or override incident command.
7. **No fabricated readiness.** Synthetic fixtures test software behavior only. They do not establish real-world sensing, accuracy, coverage, or operational readiness.
8. **Least privilege and data minimization.** Restrict collection, access, retention, and egress. Biometric, personal, precise-location, incident, and victim data are protected by default.
9. **Measurable gates.** Every workstream reports PASS, FAIL, BLOCKED, NOT TESTED, or NOT APPLICABLE, with test IDs, environment, evidence references, and owner.
10. **Reversible execution.** Use isolated branches, feature flags, migrations with rollback, and draft PRs. Preserve existing working behavior until replacement evidence is sufficient.

## 3. Target system architecture

### A. WaveRadar Core (owned domain core)
- Canonical incident, asset, building, responder, victim/occupant, observation, sensor, alert, task, route, hazard, and evidence entities.
- Versioned event envelope with stable IDs, source identity, sequence, event time, receive time, monotonic/native clock metadata where available, integrity digest, provenance, and schema version.
- Append-only evidence ledger and deterministic read models.
- Policy engine for authorization, data classification, freshness, confidence, contradiction, retention, and egress.
- Offline event journal, encrypted local persistence, durable outbox, idempotent sync, conflict resolution, export/restore.
- Provider-neutral adapter interfaces for storage, maps, identity, messaging, sensors, models, and external datasets.

### B. Lebanon Digital Twin
- Versioned geographic boundary and coordinate reference system.
- Rights-aware source catalog for parcels, building footprints, addresses, roads, terrain/elevation, hydrants, access points, water supplies, critical infrastructure, and public facilities.
- Stable building identity with source-specific crosswalks; never assume an address alone uniquely identifies a structure.
- Geometry validation for holes, multipolygons, invalid rings, clipping, coordinate transforms, duplicate features, topology, and boundary uncertainty.
- Provenance per feature: source, license/terms, retrieval time, source version, object ID, geometry digest, transformation history, quality flags, and coverage gaps.
- 2D/3D representation with explicit elevation/height source and uncertainty. Unknown height remains unknown; no invented floors or interiors.
- Temporal snapshots and change detection with valid-time vs observation-time semantics.
- Building/incident joins that preserve match confidence and ambiguity.
- Map performance budgets, spatial indexing, cache invalidation, tile coverage, offline packages, and bounded ingestion.
- Coverage dashboard that exposes missing/aged/contradictory layers rather than masking them.

### C. World Information Station (WIS)
- One incident-centered command view over the canonical Core read model.
- Map, building dossier, current scene state, responder/asset status, evidence timeline, hazard overlays, routes, and communications state.
- Time rewind/replay with deterministic event ordering, provenance, and clear distinction between original events and later annotations.
- Shared command/helmet/mobile views with role-based projections; no screen may imply that a datum is fresher or more certain than its source.
- Read-only integration first; write paths require explicit authorization and audit.
- Clear degraded/offline indicators and last-successful-sync timestamps.

### D. Android field application
- Phone is the first field interface; optimize for one-handed use, sunlight, gloves, low bandwidth, low battery, and interrupted sessions.
- Reliable capture lifecycle, device identity, permission state, sensor capability discovery, foreground/background behavior, reboot recovery, storage pressure handling, and export.
- Explicit sensor capability states: NOT_PRESENT, NOT_PERMISSIONED, NOT_SUPPORTED, INITIALIZING, AVAILABLE, DEGRADED, STALE, ERROR, and VALIDATED_FOR_ENVELOPE.
- No capability is marked spatially accurate from camera/GPS/motion availability alone. ARCore/native pose must be detected and independently checked on the actual device.
- Offline launch, restart, capture, review, and export must be physically tested without uninstalling or clearing user data.
- Debug APK, production signing, upgrade path, and release provenance are separate acceptance tracks.

### E. Sensor and Network Sensory Fabric
- Adapter contracts for RGB/thermal cameras, GNSS, IMU, barometer, magnetometer, UWB, Wi-Fi, BLE, cellular diagnostics, gas/temperature/environment sensors, vehicle systems, drones, and future mmWave/radar hardware.
- Every modality has a measurand, physical principle, hardware/firmware, calibration, sampling rate, timing quality, range, environmental limitations, interference profile, and independent ground-truth protocol.
- Wireless observations are not converted into human presence, location, identity, or vital signs without modality-specific validation and uncertainty bounds.
- Passive, lawful, consent-aware research by default. No interference, unauthorized interception, or harmful emissions.
- Fusion uses source independence, timing, spatial registration, calibration, uncertainty propagation, contradiction handling, and sensor health. Correlated sensors must not be counted as independent corroboration.

### F. Prediction and Verification Engine
- Predictions are separate, versioned artifacts with target, horizon, probability, calibration status, uncertainty interval, input evidence IDs, model/version, operating envelope, and expiration.
- Train/test separation, temporal leakage controls, baseline comparisons, calibration curves, subgroup and environment analysis, drift monitoring, abstention, and backtesting.
- Verification engine checks provenance, integrity, freshness, corroboration, contradictions, policy, and source dependence.
- The system must be able to say UNKNOWN or abstain. A prediction never becomes a measured fact.
- No autonomous tactical command, victim declaration, structural safety declaration, or route-safety guarantee.

### G. Evidence, Validation, and Research Institute
- Separate operational evidence from synthetic, simulated, exploratory, and lab research datasets.
- Immutable source records, digest verification, chain of custody, independent reviewer identity, protocol version, instrument calibration, environment, and deviations.
- Pre-registered protocols, held-out datasets, blind/independent review where practical, reproducible scripts, negative controls, and uncertainty reporting.
- Device-, firmware-, software-, and environment-specific validation envelopes.
- Historical records stay preserved and are not retroactively upgraded.
- Every capability has an evidence dossier and explicit release gate.

### H. Universal Mind / Agent Fabric
- WaveRadar-owned task, memory, evidence, policy, and audit contracts.
- Agents are isolated workers with declared role, allowed tools, data class, budget, timeout, output schema, evidence requirements, and escalation policy.
- Provider-neutral adapters; no vendor model or platform is a source of authority.
- Untrusted model output cannot modify policy, approve its own work, or trigger protected actions.
- Bounded concurrency, retry budgets, idempotency, loop prevention, cancellation, human approvals, and full action trace.
- Local/mock adapters are clearly distinguished from live provider connections. Hosted egress is deny-by-default.

### I. Guardian X, Helmet HUD, drones, and robotics
- Guardian X is a separate high-risk hardware program, not a dependency for the first WaveRadar pilot.
- Prioritize a low-risk helmet information display and phone-to-command workflow before powered exoskeleton functions.
- Any HUD must have a safe blank/degraded state, readability testing, alert prioritization, latency bounds, and no distraction-critical interaction while moving.
- Drones/robots are optional sensor platforms with their own flight/robotics safety case, operator control, geofence, lost-link behavior, evidence provenance, and legal review.
- No autonomous suppression, physical intervention, or person transport without separate engineering, regulatory, and independent safety validation.

### J. Commercialization and operations
- Keep product capability, research hypothesis, and marketing claim registers synchronized.
- Maintain a rights-aware dataset register, software bill of materials, dependency/license review, threat model, vulnerability process, backup/restore tests, incident response, and release provenance.
- Funding, grants, partnerships, sponsorships, and customer claims require verified eligibility, named counterparties, accurate status, and owner approval before submission or commitment.
- Prioritize no-cost/open resources; no purchases or paid commitments without explicit authorization.
- Gmail is the default WaveRadar email channel; drafts only unless the owner explicitly directs sending. No unverified recipients.

## 4. Immediate repository findings to resolve

These are confirmed from the current repository/PR review context; they are not claims that all other systems have been exhaustively audited.

| Finding | Impact | Required correction | Gate |
|---|---|---|---|
| PR #164 temporal bridge parser correction | Timestamp parsing is safety-relevant to ordering/replay; earlier failure is superseded | Latest head `b87214245eb13c83089938b11928937b1a6e8e2b`: Android debug, runtime audit, and quality checks all completed successfully on 2026-12-29; retain draft status until owner review | SOFTWARE CI PASS; physical replay validation NOT TESTED |
| PR #167 deterministic, bounded GIS manifest ingestion | The code sets `maxFeatures` to 100,000 by default, rejects values outside 1–100,000, rejects oversized manifests before geometry retrieval, batches at 500 by default, and reconciles requested/received IDs | Latest head `f8b9df1531daf34da241356ab76e98694f120d39`: Android debug, runtime audit, quality, and geospatial-intake checks all completed successfully on 2026-12-29; oversized-manifest preflight regression test is present. Residual review: feature-count bounds do not bound per-feature geometry complexity or total response bytes | FEATURE-COUNT BOUND + CI PASS; PAYLOAD/GEOMETRY COMPLEXITY REVIEW OPEN |
| PR #163 directly uses Base44 SDK/entities/functions for shared board and dispatch | Core collaboration/memory cannot yet be called platform-independent | Isolate Base44 adapter behind portable repository/identity contracts; add export/restore and adapter-absent tests | Portability suite PASS |
| Lebanon geometry PRs improve polygon clipping/hole handling | Synthetic geometry checks do not prove source coverage or city accuracy | Validate against licensed authoritative reference data and independent spatial checks | Dataset-specific review PASS |
| Main README reports an old 2026-10-30 status snapshot | Misleading project status and stale setup guidance | Replace with generated/current status source and evidence-backed release state | Documentation freshness check PASS |

## 5. Program workstreams and deliverables

| Workstream | Required deliverable | Exit condition |
|---|---|---|
| P0 — Build/release integrity | Reproducible web + Android build, dependency lock, SBOM, signing and upgrade policy | Clean CI and physical install/update test |
| P1 — Portable Core | Domain schema, event journal, storage adapters, migration/export/restore | Core workflows pass with Base44 disabled |
| P2 — Lebanon twin | Rights-aware, versioned city data and stable building registry | Coverage, topology, identity, provenance and freshness reviewed |
| P3 — WIS | Incident-centered command UI and deterministic replay | End-to-end replay from real captured, integrity-checked evidence |
| P4 — Android | Durable offline capture and diagnostics | Physical airplane-mode lifecycle test on supported device matrix |
| P5 — Sensors | Modality-specific adapters and validation protocols | Independent ground truth per claimed capability |
| P6 — Prediction/verification | Calibrated, abstaining prediction and evidence verification | Held-out validation and operationally bounded safety case |
| P7 — Agent fabric | Owned, bounded, auditable task orchestration | Adversarial, permission, loop, and recovery tests |
| P8 — Validation Institute | Reproducible protocols and independent review pipeline | Independent reviewer can reproduce a result from exported dossier |
| P9 — Guardian X / robotics | Separate safety cases and subsystem requirements | Independent engineering and hazard review per subsystem |
| P10 — Business readiness | Verified claims, funding/partner pipeline, cost and licensing controls | Owner-reviewed package; no automatic submission |

## 6. Critical-path sequence

### Stage 0 — Stabilize truth and build (first)
1. PR #164 parser correction now passes all three latest-head CI checks; retain physical timestamp/replay validation as NOT TESTED.
2. PR #167 now enforces a 1–100,000 feature-count ceiling, rejects oversize manifests before geometry retrieval, and passes all four latest-head checks. Review payload-byte and geometry-vertex complexity limits before treating ingestion resource use as fully bounded.
3. Establish a single authoritative status and evidence vocabulary.
4. Add CI gates that fail on unbounded inputs, invalid provenance, stale status, or synthetic-to-operational promotion.
5. Reconcile overlapping Lebanon twin PRs and shared file ownership before any integration decision.

### Stage 1 — Own the data and identity layer
1. Define canonical IDs for building, incident, responder, sensor, observation, and evidence.
2. Define portable persistence interfaces and versioned migrations.
3. Add deterministic export/import/restore and offline outbox tests.
4. Isolate Base44 and other vendors behind adapters.
5. Establish rights, lineage, and quality metadata for every Lebanon layer.

### Stage 2 — Deliver one complete field workflow
1. Load a verified Lebanon map/building subset with honest coverage indicators.
2. Open an incident and attach an actual field capture.
3. Preserve the capture offline, restart the app, and verify record/digest continuity.
4. Sync without duplicates when connectivity returns.
5. Display the same source-backed incident in WIS.
6. Replay the event timeline with original timestamps, receive times, provenance, and uncertainty.
7. Exercise failure, stale, contradictory, and missing-data states.

### Stage 3 — Add sensing and intelligence one capability at a time
1. Select one modality and measurand.
2. Define calibration and independent ground truth before implementation claims.
3. Benchmark against simple baselines and negative controls.
4. Add fusion only after timing, registration, independence, and uncertainty are characterized.
5. Add prediction only after held-out validation, calibration, and abstention gates pass.

### Stage 4 — Expand to command/helmet, multi-team, drones, and Guardian X
Each expansion is a separately gated product increment with a hazard analysis, operator workflow, failure behavior, and independent validation plan. No expansion inherits readiness from the phone prototype.

### Stage 5 — Commercialize responsibly
Prepare a working pilot dossier, evidence-backed capability matrix, security and privacy summary, deployment and support plan, cost model, licensing register, and verified partner/funding package. External commitments require owner approval.

## 7. Mandatory test and evidence matrix

- **Unit:** parsers, schema validation, ID generation, geometry predicates, policy decisions, reducers, uncertainty calculations.
- **Property/fuzz:** malformed timestamps, oversized inputs, duplicate IDs, invalid geometry, clock skew, reordered events, corrupted payloads, hostile provider output.
- **Integration:** storage adapter, outbox, sync, conflict handling, map data import, WIS read model, replay.
- **Security:** auth bypass, cross-user access, privilege escalation, secret leakage, injection, data egress, audit tampering, dependency vulnerabilities.
- **Reliability:** offline restart, process kill, low storage, battery pressure, network transition, retry storms, clock changes, partial sync.
- **Performance:** large city datasets, bounded memory, render latency, battery, network bytes, startup, replay throughput.
- **Physical:** device/sensor presence, calibration, timing, environmental variation, independent reference instrument, repeatability.
- **Human factors:** glove use, sunlight, readability, alert load, cognitive distraction, degraded-state comprehension.
- **Independent validation:** preregistered protocol, held-out data, reviewer, uncertainty, limitations, and reproducible dossier.

A gate is PASS only when its test ran on the declared commit and environment and the evidence artifact is available. Missing evidence is NOT TESTED or BLOCKED, never PASS.

## 8. Release tiers

- **Tier 0 — Research:** synthetic, simulated, exploratory, or bench-only; not field decision support.
- **Tier 1 — Field research:** controlled, supervised data capture with explicit limitations; no tactical reliance.
- **Tier 2 — Decision support pilot:** only individually validated capabilities, human confirmation, defined operating envelope, and monitored fallback.
- **Tier 3 — Operational deployment:** only after independent system-level safety, reliability, cybersecurity, human-factors, and applicable regulatory review.

No tier is inherited from a successful build or UI demonstration. A product may contain capabilities at different tiers; the UI must disclose each capability's tier and state.

## 9. Program governance and reporting

Every PR or work item must include:
- Problem and user impact.
- Scope and non-goals.
- Files/data affected and migration/rollback plan.
- Threat and hazard analysis proportional to risk.
- Test commands and exact results.
- Evidence references and limitations.
- Dependencies, license, cost, and portability impact.
- PASS/FAIL/BLOCKED/NOT TESTED/N/A status.
- Explicit statement of what was not changed.

Weekly program reporting should show: critical-path blockers, newly verified outcomes, failed gates, evidence quality, physical test needs, costs/commitments, external dependencies, and next three executable actions. Do not report activity volume as progress.

## 10. Definition of a successful overhaul

The overhaul is complete only when:
1. A portable WaveRadar Core can run and preserve essential records without Base44, Super, or a model vendor.
2. Lebanon's twin has traceable, rights-aware, quality-scored source layers and stable building identities.
3. A real field event can be captured offline, survive restart, sync once, appear in WIS, and replay deterministically with verifiable provenance.
4. Sensor capabilities are truthful, device-specific, and independently validated within declared envelopes.
5. Prediction is calibrated, uncertainty-aware, and able to abstain; verification is independently tested.
6. WIS, Android, command, and any HUD show consistent incident state and degraded-mode warnings.
7. Security, privacy, backup/restore, reliability, and human-factors gates are documented and passed.
8. Guardian X, drones, and other high-risk hardware remain separately gated.
9. Commercial claims, funding packages, and partner materials match the evidence register.
10. Every release is reproducible, reversible, and explicitly owner-authorized.

## 11. Current execution boundary

This document establishes the total-system target and sequencing. It does not modify production code, merge any existing PR, deploy services, change provider credentials, alter user data, submit applications, contact partners, purchase equipment, or certify readiness. Those actions remain separately gated. Engineering work can proceed in isolated branches and draft PRs, with tests and evidence attached for owner review.


## 12. Lebanon data rights and acquisition gate (2026-12-29)

The Lebanon ArcGIS adapter currently marks retrieved City GIS layers `rights_state: UNRESOLVED` and `persistence_allowed: false`. Preserve that fail-closed behavior. Endpoint accessibility is not a reuse license and must not enable persistence, offline caching, derivative publication, or commercial use by implication.

### Legal/source findings to route for review

- Missouri RSMo § 67.1850 says community GIS information is generally public unless properly closed, but does not require disclosure in machine-readable form absent a license agreement and contemplates GIS licensing. This establishes a possible records/licensing route, not automatic permission to reuse each layer: https://www.revisor.mo.gov/main/OneSection.aspx?section=67.1850
- City of Lebanon Council Bill 6097 (2021) records a web-mapping software agreement involving GISinc and ArcGIS Online/Pro. It does not establish rights for every current service, dataset, or feature layer: https://www.lebanonmissouri.org/DocumentCenter/View/35160/Council-Bill-No-6097--Agreement-Web-Mapping-Software-Geographic-Information-Services-Inc
- OpenStreetMap data is licensed under ODbL, with attribution and share-alike obligations; public tile/API services have separate usage policies. Do not treat OSM data rights as unlimited rights to use the public tile service as a production backend: https://www.openstreetmap.org/copyright and https://osmfoundation.org/wiki/Licence_and_Legal_FAQ

### Mandatory per-layer rights register

For boundary, parcels, buildings, addresses, roads, hydrants, utilities, terrain/LiDAR, and critical facilities, record publisher, service/item/layer ID, source URL, retrieval method, terms/license URL, attribution, update cadence, privacy classification, and explicit permissions for persistent storage, offline caching, derivatives, redistribution, and commercial use.

Use per-layer states: `APPROVED`, `APPROVED_WITH_CONDITIONS`, `PUBLIC_VIEW_ONLY`, `LICENSE_REQUIRED`, `RESTRICTED`, or `UNKNOWN`. Only explicit, reviewed permissions may set `persistence_allowed=true`. Automated tests must prevent unresolved/restricted data from entering persistent or offline packages.

Tracking issue: https://github.com/tripocolypse417-ship-it/CMVisual/issues/170. Any request to the City must remain a draft until owner approval. No external contact, paid agreement, purchase, or legal conclusion is authorized by this engineering baseline.
