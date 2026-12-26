# WaveRadar Integrated Phone Sensing Lab — Wi-Fi, Audio, Vision, and Tracking

**Status:** Research implementation branch; design and one native diagnostic adapter change committed. **Not a validated through-wall capability.**

## Objective

Advance the existing CMVisual / WaveRadar phone-first sensing and Daredevil HUD work without restarting it. Use the existing Samsung Android phone, its current Wi-Fi association, microphone, camera/MoveNet pose pipeline, IMU, stable track bookkeeping, native sensor bridge, and existing validation queue. Keep every modality independently attributable.

The first target is a reproducible, consent-based presence and movement experiment. A hidden person's exact skeleton, posture, identity, breathing rate, or coordinates must not be drawn as measured merely because a renderer can draw a human figure.

## Verified repository baseline

The current `main` branch already contains:

- `docs/DAREDEVIL_VISION_SPEC.md`: locked-target HUD, skeleton/keypoint display, movement trail, evidence states, and an isolated experimental RF/CSI adapter direction.
- `docs/PHONE_FIRST_SENSING_ROADMAP.md`: phone-first sensors and a separate experimental CSI research phase.
- `docs/CMVISUAL_VALIDATION_LAB.md` and the Research & Validation Institute charter: repeatable tests, ground truth, provenance, retained failures, and no automatic promotion.
- `src/hooks/usePoseDetector.js`: MoveNet multipose with 17 body keypoints for camera-visible people.
- `src/hooks/useTrackManager.js`: local stable-ID track history and movement trail bookkeeping.
- `src/components/WallVisionScene.jsx` and `src/components/WallVisionOverlay.jsx`: articulated human visualization and external-sensor presentation. These are renderers, not sensing devices.
- `src/components/DaredevilVisionHUD.jsx`: sensor/status and target display. Its Wi-Fi/CSI and microphone rows already distinguish unverified inputs.
- `native/android/WaveRadarSensorsPlugin.java`: native IMU, barometer, light, proximity, camera, Wi-Fi RTT hardware-feature status.
- `native/android/WaveRadarRangingPlugin.java`: Android Wi-Fi RTT capability and ranging path, requiring a compatible responder and permissions.
- `src/pages/PhysicalValidation.jsx` and `src/lib/physicalValidationEvidence.js`: timed capture, operator markers, per-sensor freshness, and evidence classification.

## This branch's concrete implementation

The native sensor snapshot now attempts to record the current Android Wi-Fi association's:

- RSSI in dBm
- channel frequency in MHz
- negotiated link speed in Mbps
- sample timestamp and source provenance

The sample is labeled as a measurement of the phone-to-access-point link only. It is explicitly **not** a target range, person detection, CSI, or through-wall measurement. If Wi-Fi is disabled, disconnected, permission-restricted, or unavailable on the device, no synthetic measurement is inserted.

The capability snapshot reports that CSI capture is not exposed by this adapter. That is an adapter limitation, not a claim that the chipset is physically incapable of CSI.

## Sensor lanes and allowed claims

| Lane | Input | Permitted result | Not permitted without new evidence |
|---|---|---|---|
| Vision | Camera + MoveNet | Visible-person keypoints, visible track, camera-space movement | Continuing a camera track through an opaque wall |
| Wi-Fi link | Android WifiManager | Current phone-to-AP RSSI, frequency, link speed | Person detection, range, direction, identity, breathing |
| Wi-Fi RTT | Android WifiRttManager | Distance to a discovered compatible RTT responder, with returned uncertainty | Distance to a person; ordinary AP compatibility is not assumed |
| CSI / RF research | Dedicated supported CSI/beamforming feedback path if actually exposed | Experimental channel-feature time series and validated presence/motion hypotheses | Exact skeleton, posture, person identity, or operational through-wall tracking |
| Audio | Microphone, only after informed consent and permission | Local audible-event / breathing-cadence candidate when signal quality supports it | Breath chemistry, reliable respiration through walls, identity |
| IMU | Android SensorManager / DeviceMotion | Phone motion and orientation measurements | Target motion unless independently correlated |
| Fusion | Source-specific observations | Time-aligned, provenance-preserving corroboration | Confidence inflation from duplicate or dependent sources |

## Immediate experimental protocol

### A. Phone and network baseline

1. Record device model/build, app build, Android API level, Wi-Fi band/frequency, current AP identity only in a protected local record, phone placement/orientation, and environmental conditions.
2. Capture a stationary empty-room baseline for at least 60 seconds.
3. Capture a consenting participant standing still, then walking on a pre-marked path, in direct line of sight.
4. Repeat the same sequence with the participant behind one wall, then repeat with no participant.
5. Keep phone position, AP, orientation, network load, and trial duration controlled. Randomize trial order where practical.
6. Repeat trials; retain every run, including null and contradictory results.

### B. Audio lane

1. Request microphone permission only after the operator starts an explicitly labeled audio trial.
2. Obtain participant consent before recording or processing their breathing.
3. Process locally; default to feature-only storage, not raw audio retention.
4. Record audio availability, clipping/noise, sample rate, signal quality, and whether breaths were actually audible.
5. If breaths are audible, estimate cadence as an experimental derived value and compare against an independent reference. If not audible, report NO DATA.
6. Do not claim microphone breathing detection through a wall.

### C. Ground truth and analysis

Use independent operator markers for participant present/absent, visible/occluded, stationary/moving, wall/material, and trial start/end. The operator marker is ground-truth reference metadata, not a sensor measurement. Keep the final evaluation trials separate from any tuning trials.

Report at minimum: detection sensitivity, false-positive rate per empty trial, missed detections, time-to-detection, movement/no-movement discrimination, location error only if a method genuinely produces a location, track continuity, and confidence calibration. Report sample counts and uncertainty; do not publish one blended score that hides failures.

## Evidence contract

Every observation must retain: experiment/run ID, protocol version, device ID, modality, sensor/adapter version, source timestamp and clock domain, receipt timestamp, units, freshness, raw or derived feature reference, evidence class, uncertainty, quality flags, consent basis, and integrity digest where feasible.

Allowed classes remain distinct: `MEASURED`, `DERIVED`, `INFERRED`, `PREDICTED`, `EXPERIMENTAL`, `SIMULATED`, `UNKNOWN`, `UNAVAILABLE`, and `GROUND_TRUTH_OPERATOR_MARKER`.

A renderer may display a translucent person-shaped graphic only as an explicitly labeled visualization placeholder. For hidden targets, default to an uncertainty region or activity indicator; do not fabricate articulated joints or exact coordinates.

## Acceptance gates

- **PASS:** reproducible data capture, source timestamps/provenance, no synthetic substitutions, independent ground truth, controlled repeat trials, and pre-registered thresholds met on held-out runs.
- **FAIL:** false positives, unstable track association, invalid timestamps, evidence contamination, or thresholds not met.
- **BLOCKED:** required radio/CSI interface unavailable, required permissions absent, compatible RTT responder absent, or no independent ground truth.
- **NOT TESTED:** no physical run has been completed.
- **N/A:** a modality is outside the experiment's declared scope.

No capability is promoted to firefighter operational use on the basis of a design document, renderer, RSSI variation, a single participant trial, or a successful software build.

## Current gate snapshot

| Capability | Status | Reason |
|---|---|---|
| Camera-visible skeleton | Existing implementation; physical performance not revalidated here | MoveNet source exists; requires live camera and held-out tracking tests |
| Stable local track history | Existing implementation; physical continuity not revalidated here | Track manager uses detector IDs; occlusion/reacquisition needs controlled validation |
| Wi-Fi link diagnostics | Implemented on this branch; build/device test pending | Captures phone-to-AP RSSI/frequency/link speed when Android exposes them |
| Wi-Fi RTT | Existing adapter; device/AP availability not tested in this turn | Requires supported phone, permissions, and compatible responder |
| CSI human sensing | BLOCKED / NOT TESTED | Current phone adapter does not expose CSI; no CSI time series or person-sensing result verified |
| Microphone breathing features | NOT IMPLEMENTED / NOT TESTED | HUD reports microphone state unknown; no validated audio analysis pipeline found |
| Through-wall human skeleton | NOT VALIDATED | No RF-derived joint measurements or independent spatial ground truth |

## Safety, privacy, and scope

Use only a consenting participant and a network the operator is authorized to test. Do not identify a person from radio or audio features. Do not retain raw audio by default. Do not scan or interrogate networks outside the authorized scope. No automatic merge, deployment, purchase, or operational safety claim is authorized by this research branch.

## Next implementation sequence

1. Build and run native lifecycle, physical-validation evidence, queue, and Android build checks.
2. Verify the Wi-Fi link sample on the actual Samsung device; record missing permission/API behavior honestly.
3. Add a consent-gated local audio feature collector and test it separately from radio sensing.
4. Determine whether the handset's actual chipset/driver/firmware exposes CSI or beamforming feedback through a supported interface. If not, mark phone-only CSI BLOCKED and keep the existing zero-cost research path limited to link metrics and RTT.
5. Add an isolated RF feature adapter only after a real supported source is identified.
6. Run the pre-registered controlled experiment, preserve all runs, and validate independently before changing HUD claims.
