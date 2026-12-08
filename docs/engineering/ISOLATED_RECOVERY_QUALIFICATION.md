# Isolated Android recovery qualification — research only

Refs #92, #99, #107, #124, #126. This protocol is NOT an operational acceptance test, a safety certification, proof of physical accuracy, or permission to deploy. Do not uninstall existing apps, clear application storage, or use actual emergency records. No live incidents, victims, or human exposure to hazards.

## Prerequisites
- Identify exact APK build commit, artifact SHA-256, app ID, device model, Android version, test operator, witness, and test run ID. Record expected behavior before execution. Do not use a production signing key or credentials.
- Use the isolated app com.waveradar.fieldtest.repair20261206 on a compatible test device. If Android rejects install, stop; never uninstall another version to force an install.
- Use a fresh unique run ID (8–64 letters/digits/underscore/hyphen). Preserve prior records; avoid sensitive notes. Use a witness-controlled test log and save original JSON exports to a separate authorized storage location before each disruption. Record SHA-256 of each entire file independently of the app. No overwrite or editing.
- Confirm airplane mode and Wi-Fi/Bluetooth off as applicable through OS controls; a WebView network label alone does not prove isolation. Record independent observation of each physical step and elapsed time.

## Four-stage test
1. BASELINE: enter and save manual annotation WR_TEST:<run-id>:BASELINE. Export baseline.json. Confirm export retained externally before disruption.
2. AFTER_FORCE_STOP: using Android settings force-stop the isolated test app, reopen offline, inspect original count and checksum. Enter WR_TEST:<run-id>:AFTER_FORCE_STOP. Export after-force-stop.json.
3. AFTER_REBOOT: reboot phone, confirm network state, reopen isolated app offline, inspect originals. Enter WR_TEST:<run-id>:AFTER_REBOOT. Export after-reboot.json.
4. AFTER_OFFLINE_RECAPTURE: capture a native sensor snapshot while stationary in a safe location; if no recent sample is reported, retain the failure rather than substitute a simulation. Enter WR_TEST:<run-id>:AFTER_OFFLINE_RECAPTURE and export after-offline-recapture.json. Keep all exports, including any failure artifacts. Export timestamps must advance; record clock discontinuities as a test limitation rather than altering timestamps.

An independent reviewer executes:
`node scripts/audit-isolated-field-exports.mjs --self-test`
`node scripts/audit-isolated-field-exports.mjs --protocol <run-id> baseline.json after-force-stop.json after-reboot.json after-offline-recapture.json`

A successful protocol report means only RECOVERY_EXPORT_PATTERN_MATCH_ONLY: expected distinct annotations and a new recently reported native sample appeared, retained records match, and no listed boundary violation was detected. It cannot establish that the phone actually restarted, was offline, that timestamps are accurate, that sensor values are truthful, or that there are no omissions before the baseline. Independently witnessed actions and externally retained original exports are separate evidence requirements. A same-file replay or stale-sample result fails the protocol. Store complete report and denominators; retain every failure.

## Release blockers (do not waive for schedule)
- Any missing or changed previously exported original, duplicate ID, invalid envelope, unexplained checksum mismatch, unrecorded exclusion, or unverifiable test step.
- No independently witnessed hardware run; no native encrypted journal durability, power-loss/storage-pressure test, or verified signing continuity.
- No authenticated, durable server receipt binding device, incident, event ID and payload digest; no server receipt may be inferred from local state.
- No validated metric calibration, frame transform, uncertainty and independent reference for spatial overlays.
- No independently measured false-positive/false-negative and abstention performance for detection; no victim-presence/absence or route-safety assertions.
- No qualified security, human-factors, hardware and domain safety review and applicable regulatory/standards qualification for intended use.

## Expansion
Repeat on separate devices, OS versions, different storage conditions and offline/online transition patterns with preregistered sample sizes and acceptance limits. Test invalid permissions, corrupted imports, stale measurements, crash during write, concurrent events, clock jumps, and low storage. Keep controlled failure observations separate from synthetic fixtures. Use qualified independent labs for physical calibration and statistically defensible sampling, not just internal tests. Do not perform live-fire, hazardous atmosphere, rescue lifting, space survival or actual patient testing under this protocol.
