# WaveRadar Fusion: evidence-first reference architecture (research only)

## Architecture
1. **Authorized adapters** ingest camera/thermal/IMU/range/environment/drone observations only through documented permissions. Capture raw bytes or hashes, device and firmware IDs, monotonic and wall-clock timestamps, calibration provenance, units, and coordinate frames. Never infer permission from network proximity.
2. **Immutable incident journal** stores content hashes, append-only event IDs, clock-sync metadata, redactions, and source lineage. Replay must be independent of arrival order.
3. **Calibration and synchronization gate** requires validated camera intrinsics, sensor extrinsics, frame graph, drift bounds, clock offsets, and time uncertainty. Reject unknown transforms, unit mismatches, stale frames, and discontinuous clocks. Calibration IDs must bind to the sensor, frame pair, and applicable time range.
4. **Association gate** uses independently defined fixture/target IDs for bench studies. Unknown identities remain unassociated; no person detection or device-to-person linkage.
5. **Robust fusion engine** transforms observations to a shared metric frame, propagates full covariance with Jacobians, checks innovation residuals and chi-square gates, handles correlated observations and outliers, and preserves competing hypotheses. Inverse-variance averaging is a baseline only and must not be presented as a general-purpose estimator.
6. **World-model projection** publishes time-indexed 3D geometry, hazards and provenance as measured/derived/inferred/simulated, plus uncertainty and data age. Never silently convert GNSS degrees to meters or label inferred occupancy as measured.
7. **Independent reference evaluator** compares against physically measured, separately logged ground truth; reports RMSE, median/p95 3D error, calibration residual, completeness, false associations, latency, availability, and failure modes. Simulated references have separate metrics.
8. **Incident replay and UI** render source observations and fused estimates at any time, with confidence, missing-data overlays, and explicit 'experimental/not operationally validated' status. Offline Android capture and truck/command-center compute use the same event schema.

## Release gates
- **G0 contract**: authorization, schema, timestamps, determinism, malformed packet, duplicate IDs and no evidence-class promotion.
- **G1 bench**: rigid-transform and covariance math against analytical fixtures; adversarial clock drift, missing calibration, correlated sources, outliers and sensor dropout.
- **G2 physical**: documented controlled test protocol, independent ground truth and calibration; predeclared accuracy/latency thresholds, repeated sessions and holdout fixtures.
- **G3 external**: independent laboratory replication and privacy/security assessment.
- **G4 operational**: separately governed safety case, responder human factors, agency review and deployment authorization. Passing G0-G3 alone never grants G4.

## Immediate technical risks
- Current spatial fusion accepts packet-supplied uncertainty without calibration proof; targetId association is caller-supplied; 'world' coordinates are trusted without an origin/CRS contract.
- Scalar inverse-variance averaging assumes independent isotropic errors and can become overconfident with correlated sources.
- Ground-truth referenceClass is caller-declared; no cryptographic or institutional verification exists. A label is not proof.
- The current test fixture checks contract behavior, not physical accuracy.

## Next implementable vertical slice
A fixture-only offline Android capture bundle with a signed manifest, explicit world origin and frame graph, sensor calibration validity windows, monotonic clock offset estimate, full covariance, independent reference CSV, deterministic replay hash, and a downloadable discrepancy report. Build separate negative tests before live use. No autonomous emergency decisions or clinical claims.
