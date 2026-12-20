# WaveRadar system-wide architecture, security, acquisition and retention audit
Date: 2026-12-20. Scope: selected CMVisual files on draft PR #140, static read-only inspection. Not a penetration test, full repository audit, server configuration review, or independent validation. Findings are code-level risks requiring reproduction and remediation.

## Priority 0 — evidence and identity trust boundaries
1. `src/hooks/useSensorBridge.js` accepts WebSocket and `waveradar:range-frame` event frames with numeric range/angle validation, but inspected ingress does not demonstrate signed device identity, allowlisted origin, replay protection, incident authorization or cryptographic verification. Treat this as **untrusted research input** until independently authenticated. Do not promote it to verified victim evidence.
2. `src/hooks/useFederatedWorld.js` accepts browser-dispatched federated packets and team designations, and redispatches target-designation events. Inspected path lacks authenticated signer/role/incident authorization and integrity checks. Quarantine remote designations from operational target controls until verified.
3. `src/lib/victimEvidenceGate.js` and `src/lib/wirelessMedicalEvidence.js` rely on supplied strings such as `integrityStatus: verified`, `independentValidation: verified`, and `authorized: true`. These are declarations, not independently verified attestations. Require server/ledger-verified signatures, hashes, authorization decisions and ground-truth record references.
4. `src/lib/AuthContext.jsx` bypasses remote auth checks on native Capacitor platform; `src/api/base44Client.js` uses `requiresAuth:false`. Confirm backend-enforced RBAC and tenant isolation before handling incident or medical data. Client-side route checks are not authorization.

## Priority 1 — data lifecycle and privacy
5. `src/hooks/useWorldTimeline.js` stores up to 8,000 timeline events / ~4 MB in browser `localStorage`, potentially including `geo`, positions and provenance, with no observed age-based expiry, user deletion flow, or encryption-at-rest controls. Establish explicit retention tiers, consent, least-data collection and secure erasure; do not silently delete evidence under legal hold.
6. `src/lib/readinessLocalStore.js` saves diagnostic snapshots to IndexedDB without TTL, quota, per-user partitioning, encryption or access revocation. Its local-only claim is not a backup or durable evidence guarantee. Provide export/verification, bounded retention and explicit delete controls with evidence-hold exceptions.
7. `src/lib/app-params.js` reads access_token from URL and persists it in `localStorage`; URL cleanup occurs afterward. Review leakage through browser history, referrer, logs, extensions, XSS and cross-origin contexts. Prefer short-lived auth-code exchange, secure platform credential storage and backend session controls.
8. `src/hooks/useFederatedWorld.js` stores a persistent device identifier in localStorage/sessionStorage and a one-year cookie. Document its purpose, rotation, revocation, retention and privacy implications. Validate federation data minimization end-to-end.

## Priority 1 — acquisition quality and safety
9. Implement an acquisition inventory per source: owner, lawful basis/consent, source ID, device identity, firmware, calibration, clock sync, location precision, units, coordinate frame, uncertainty, raw hash, event ID, transport security, permitted uses and expiry.
10. Gate wireless CSI/mmWave/UWB and medical inference behind compatible hardware, consent, calibrated reference instruments, independent validation and bounded research labels. Wi-Fi/cellular metadata cannot independently produce through-wall imagery or diagnoses.
11. `src/lib/guardianChallengeBenchmark.js` trusts boolean `groundTruthIndependent` and `personPresent` from caller. Require external ground-truth manifest, reviewer identity, dataset version, negative cases, blinded testing and reproducible metrics with confidence intervals.
12. `src/lib/incidentEvidenceLoop.js` returns replay *references* but explicitly does not write an immutable ledger. Complete an append-only signed incident event log with replay determinism and export integrity checks before claiming evidence-preserving replay.

## Priority 2 — reliability and operational controls
13. One-click readiness is a browser capability check, not native sensor integration. Add permission denial recovery, storage read-back verification, offline outbox, sync receipts, native bridge tests, crash recovery and APK signing/install identity tests.
14. Validate telemetry, alert wording and `ACTIVE TARGETS` labels in `src/pages/Home.jsx` against provenance. Avoid presenting inferred or simulated targets as observed persons.
15. Define data-owner and operator roles, least privilege, audit logs, incident-scoped access, break-glass policy, medical-data segregation, threat model, backup/restore tests, incident response and breach handling.
16. Establish source and dependency SBOM, license audit, dependency pinning, secret scanning, SAST/DAST, CI artifact signing and independent security review. CI success alone does not establish runtime security.

## Recommended staged overhaul (no merge/deploy)
A. **Contain**: make untrusted ingress and federated designations visibly research-only; prevent promotion to verified/operational without trusted attestations.
B. **Inventory**: document every collection point, payload, transport, sink, access role, lawful basis, retention period and deletion/legal-hold behavior.
C. **Secure**: backend authorization, per-incident scoping, authenticated device enrollment, signed evidence, encrypted local storage and secure token handling.
D. **Prove**: independent calibration/ground truth, adversarial negative tests, false-alert and miss-rate benchmarks, immutable replay verification.
E. **Release**: Android signed-build testing, WIS end-to-end demonstration, lab approval, scoped pilot and monitoring.

## Decision
**HOLD for operational life-safety and clinical claims. GO for isolated, consented research prototypes and remediation work on draft branches.** No credentials or server-side policies were inspected. Severity labels are triage priorities, not confirmed exploits.
