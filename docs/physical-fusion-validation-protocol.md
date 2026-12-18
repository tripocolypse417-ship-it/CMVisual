# WaveRadar controlled physical fusion validation protocol

Status: PLANNED, NOT EXECUTED. Research-only. No emergency operational use.

## Equipment and fixtures
- Two or more authorized sensors capable of reporting a shared, stationary fixture's position in meters; a calibration board/rig and independently measured reference coordinates.
- Android offline capture device and separate ground-truth recording sheet or logger. Independent measurement must not be derived from the fusion estimate.
- Document sensor serial numbers, calibration versions, mounting geometry, firmware, environment, and time-sync method. Avoid collecting bystanders' personal data.

## Pre-registration before capture
- Declare incident ID, fixture ID, metric world-frame origin, axes, unit conventions, test distances, holdout positions, acceptance thresholds and excluded conditions.
- Independently measure reference positions and preserve original measurements, operator, instrument uncertainty, and measurement time.
- Specify repeated trials, operator changes, dropout tests, outlier injections, device restart, offline operation and replay ordering.
- Set quantitative acceptance thresholds before viewing results; do not invent pass thresholds retrospectively.

## Procedure
1. Verify explicit device authorization, camera/motion permissions, firmware and calibration expiry. Record frame graph and clock offset uncertainty.
2. Capture sensor events while offline; log monotonic capture time, wall-clock time, source ID, calibration and uncertainty. Hash the raw evidence.
3. Record independent physical reference for each fixture. Keep reference data out of the fusion estimator.
4. Replay offline and after reconnection; compare output and replay digest; record lost/duplicate events and clock discontinuities.
5. Evaluate 3D error, median/p95, RMSE, repeatability, latency, missing data, false associations and outlier sensitivity. Keep simulated fixtures in a separate report.
6. Repeat with changed fixture positions and sensor occlusions; record every failed run and reason.
7. Obtain independent laboratory review of instruments, reference measurements and statistical analysis before any field-readiness claim.

## Stop conditions
Missing authorization, invalid calibration, unreliable time base, unknown coordinate origin, no independent ground truth, data loss without disclosure, or unsafe test environment => stop and mark INDETERMINATE/FAILED as appropriate.

## Evidence package
Capture manifest, raw hashes, calibration and clock records, reference records, versioned source commit, replay digest, per-trial results, failures, and independent reviewer signature. No internal checkbox or simulated data grants operational approval.
