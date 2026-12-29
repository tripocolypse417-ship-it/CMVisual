# LIFEGRID: WaveRadar Universal Signal Fusion Engine
## Engineering specification — research branch

**Status:** Proposed architecture; implementation and validation not yet demonstrated.
**Scope:** Design specification only. No operational safety claims, no merge, no deployment.

## 1. Mission

LIFEGRID is the shared spatiotemporal evidence and inference engine for WaveRadar. It does not merely concatenate sensor feeds. It estimates a changing incident state from asynchronous, heterogeneous, incomplete observations; preserves each observation's provenance; identifies conflicts and blind spots; evaluates competing explanations; and supplies bounded estimates to WIS.

Primary objectives:
1. Improve responder and occupant safety through earlier, better-qualified situational awareness.
2. Reduce time spent locating, reconciling, and interpreting incident information.
3. Reduce duplicated sensing, unnecessary travel, communications load, and resource waste.

LIFEGRID is decision support. It does not autonomously command personnel, certify routes as safe, diagnose people, or replace incident command.

## 2. Core design: evidence first, state second, inference third

Maintain three separate layers:

- **Observation ledger (immutable):** what a source actually reported, with original units/value/payload reference, source identity, capture time, receive time, coordinate frame, calibration/health metadata, quality flags, and content digest.
- **Estimated world state (versioned):** best current estimates of entities and conditions, each with uncertainty, supporting observation IDs, rejected/outlier observation IDs, and validity interval.
- **Hypothesis and forecast ledger:** possible explanations and future states, each tied to model/version, assumptions, horizon, calibrated uncertainty, falsifiers, and later outcome assessment.

Never overwrite an observation with a fused estimate. Corrections are append-only superseding records. Late-arriving data updates a new state revision; it does not rewrite history.

## 3. Signal families and adapters

Adapters are capability-discovered and optional. The system must not assume a device has a sensor merely because a schema supports it.

### Visual / electromagnetic
RGB, thermal infrared, near infrared, multispectral/hyperspectral where available, depth cameras, LiDAR, mmWave radar, other radar modalities.

### Position / motion / spatial
GNSS, UWB, Wi-Fi and Bluetooth positioning, IMU accelerometer/gyroscope/magnetometer, barometer, ARCore or other visual-inertial pose, drone telemetry, vehicle telemetry.

### Atmosphere / environment
CO, CO2, O2, combustible gas, VOC, particulate matter, temperature, humidity, pressure, wind and airflow, water level and other supported environmental probes.

### Human / responder
Heart rate, HRV, respiration, SpO2, motion/stillness, fall events, body-temperature estimates, SCBA/air-supply telemetry, manual distress signals. Physiological values are sensitive data: minimize collection, restrict access, define retention, and do not infer a medical diagnosis.

### Infrastructure / incident
Alarm panels, sprinkler and suppression status, utility state, building-management systems, dispatch/CAD, radio transcription where authorized, incident command entries, road closures, weather, GIS, verified building records and approved floor plans.

Every adapter declares: modality, units, coordinate frame, sampling behavior, expected latency, calibration method, health indicators, failure modes, privacy class, retention class, and whether data is direct, transformed, or human-entered.

## 4. Canonical observation envelope

Required fields:
- observation_id (globally unique)
- source_id, device_id, adapter_id, firmware/software version
- modality, measurement_name, value, unit
- captured_at, received_at, clock_quality
- location (optional), coordinate_reference_system, spatial_uncertainty
- measurement_uncertainty and uncertainty_type
- calibration_id/status and sensor_health
- quality_flags, provenance_chain, raw_payload_digest
- privacy_class, retention_policy, consent/authority basis where applicable

Unknown is represented as unknown, never as zero. Missing timestamps, units, coordinate frames, calibration, or source identity are explicit quality defects.

## 5. Fusion pipeline

1. **Ingest:** authenticate source, validate schema, preserve raw payload/digest, assign receipt metadata.
2. **Normalize:** convert units with recorded transformations; retain original values; transform coordinates only when source and destination frames are known.
3. **Time alignment:** estimate clock offset and uncertainty; use event time, not arrival order; preserve out-of-order and late observations.
4. **Quality assessment:** detect saturation, drift, stale readings, impossible rates, duplicate packets, missing calibration, device faults, and environmental interference.
5. **Association:** determine whether observations may refer to the same entity/event using spatial-temporal gates and modality-specific likelihoods. Keep ambiguous associations probabilistic.
6. **State estimation:** update only the state dimensions supported by the observation. Carry covariance/uncertainty and source lineage.
7. **Conflict analysis:** retain competing measurements, test common-cause faults, and flag disagreement rather than averaging incompatible signals.
8. **Hypothesis generation:** propose explanations with supporting and disconfirming evidence.
9. **Forecasting:** produce time-bounded forecasts with assumptions and uncertainty.
10. **Verification:** compare forecasts with later independent observations and record calibration/performance.
11. **Delivery:** publish role-appropriate information with freshness, confidence, provenance, and limitations.

## 6. Mathematical methods — selected by problem, not forced globally

- Position/pose: EKF/UKF or factor-graph smoothing where motion and sensor models justify them; report covariance and frame validity.
- Multi-target tracking: gated probabilistic data association or multi-hypothesis tracking; preserve identity ambiguity.
- Binary/event detection: calibrated likelihood ratios or Bayesian evidence updates only when conditional-dependence assumptions are addressed.
- Environmental fields: spatial interpolation or physics-based models only within validated boundary conditions; distinguish measured points from interpolated regions.
- Hazard progression: physics-informed simulation plus empirical correction; scenario ensembles rather than single deterministic lines.
- Resource optimization: constrained routing/scheduling with explicit safety, capability, availability, and command constraints.

Do not naively multiply sensor probabilities when sources share a camera, power supply, algorithm, network, or environmental failure mode. Model dependency groups and common-cause failures. A confidence score must be calibrated against labeled outcomes, not chosen by intuition.

## 7. Cross-modal capabilities

### A. Corroborated presence hypotheses
Combine radar/motion, thermal, visual, acoustic, and contextual evidence to estimate possible human presence. Output: probability, location region, time, supporting modalities, contradictions, and recommended verification. A single thermal or radar return is not proof of a person.

### B. Responder integrity and distress awareness
Combine wearable/SCBA status, movement, location, and environmental exposure trends. Detect deviations and communication loss; distinguish observed distress signals from inferred risk. Provide alerts with source and age. Do not issue medical diagnoses.

### C. Building hazard state
Associate thermal, atmospheric, visual, alarm, sprinkler, and verified building-geometry observations with rooms/zones/floors. Track measured values separately from estimated spatial fields. No unsupported structural-stability or safe-entry declaration.

### D. Dynamic route constraints
Combine verified geometry, closures, responder location, environmental observations, and forecast scenarios. Produce candidate paths with blocked/unknown/hazardous segments and uncertainty. A route is not labeled safe merely because no hazard was detected.

### E. Sensor disagreement as an early-warning signal
Detect when modalities diverge beyond expected uncertainty. Investigate calibration drift, occlusion, stale packets, clock skew, environmental interference, and genuine scene change. Disagreement is itself a first-class event.

### F. Information-gap and next-best-observation planner
Identify which unknown has the greatest decision impact. Rank possible observations by expected information gain, acquisition time, safety exposure, energy/bandwidth cost, and asset availability. Recommend a drone viewpoint or sensor check only when its expected value exceeds its cost and operational constraints. Human command retains tasking authority.

### G. Incident temporal reconstruction
Replay what was observed, what the system believed at each time, what it forecast, what responders were told, and what later evidence confirmed or refuted. Support “as-known-then” and “recomputed-with-later-evidence” views; never conflate them.

### H. Resource and footprint optimization
Reduce redundant data streams, duplicate sensor deployments, unnecessary vehicle trips, and repeated manual reconciliation. Preserve critical raw evidence and graceful degradation. Quantify actual savings against a documented baseline.

## 8. Lebanon digital twin integration

Lebanon, Missouri is the first regional backbone, not a disposable demo. Represent roads, parcels, terrain, building footprints, verified building attributes, approved floor plans, utilities, responder facilities, and incident zones as versioned spatial entities.

Each entity/layer must include source, license/authority, capture date, update date, positional accuracy, completeness, and confidence. Unknown interiors remain unknown. Do not invent occupancy, floor plans, construction details, hydrant status, or utility states.

The digital twin consumes LIFEGRID state updates and provides spatial context to fusion. LIFEGRID observations can propose updates, but changes to authoritative building records require provenance and review.

## 9. Offline-first and fault tolerance

- Local durable append-only queue; bounded storage with explicit retention and priority tiers.
- Store-and-forward synchronization with idempotency keys and conflict-aware merge.
- Monotonic sequence numbers plus wall-clock time and clock-quality metadata.
- Continue local estimation when disconnected; visibly mark stale shared state.
- No silent sensor substitution; no fabricated values during outage.
- Backpressure and adaptive sampling must protect safety-critical observations.
- Encrypt sensitive data in transit and at rest; role-based access, audit logs, key rotation, and tested deletion/retention policies.

## 10. Security, privacy, and safety controls

Threat model spoofed sensors, replayed packets, compromised devices, malicious or corrupted firmware, clock manipulation, location spoofing, poisoned model inputs, unauthorized surveillance, and data exfiltration.

Authenticate devices; sign or integrity-protect messages where feasible; detect replay; isolate untrusted feeds; least-privilege access; audit every read/export; minimize personally identifiable and physiological data. Provide human-readable alert rationale and a clear degraded/uncertain state. No autonomous life-critical control.

## 11. Validation program and measurable gates

All tests must use independent ground truth and preserve failed runs.

- Data integrity: 100% of accepted observations have stable IDs, source lineage, units, and digest or documented exception.
- Time: characterize clock offset, jitter, end-to-end latency, and late-arrival behavior by device class.
- Position: report median, 95th percentile, tail error, coverage, and outage behavior against surveyed ground truth; no room-scale claim without room-scale ground truth.
- Detection: report precision, recall, false alarms per hour/area, missed detections, and subgroup/environment conditions.
- Fusion: compare against each individual modality and simple baselines; conduct ablations and common-cause fault injection.
- Forecasting: evaluate Brier score/calibration, lead time, false-alert rate, missed-event rate, and performance by horizon.
- Offline: physical disconnect, process restart, device reboot, storage pressure, reconnection, duplicate delivery, and power-loss tests.
- Replay: deterministic reconstruction of the same event-time state from the same evidence and software version.
- Resource benefit: compare time, travel, bandwidth, energy, and equipment/personnel utilization to a documented baseline.
- Human factors: alert comprehension, workload, acknowledgment, override, and failure-to-notice studies with responders.

Status vocabulary: PASS, FAIL, BLOCKED, NOT TESTED, N/A. No certification or operational-readiness claim without applicable independent evaluation.

## 12. Implementation sequence

**Phase 0 — Repository and evidence audit:** map existing sensor adapters, event schemas, validation harnesses, mobile/offline paths, and known blockers. Preserve historical evidence.

**Phase 1 — Evidence spine:** canonical envelope, immutable ledger, provenance, quality flags, unit/time normalization, deterministic replay tests.

**Phase 2 — First useful fusion slice:** fuse currently available phone GPS, camera metadata, and IMU without claiming unavailable ARCore/spatial pose. Add clock/quality/conflict reporting and compare to independent references.

**Phase 3 — Spatial twin:** connect Lebanon GIS/building entities with explicit completeness and source metadata; ingest only authorized datasets.

**Phase 4 — Cross-modal plugins:** add thermal, UWB/mmWave, gas/environmental, wearable/SCBA, and drone adapters only when actual hardware/data and validation references exist.

**Phase 5 — Prediction and active information gathering:** add independently evaluated hazard forecasts and next-best-observation ranking.

**Phase 6 — WIS operational integration:** role-based mobile/command views, offline synchronization, alert rationale, incident replay, and human-controlled workflows.

## 13. First acceptance slice

The first build is deliberately narrow and testable:
- Ingest real supported Android GPS and IMU events with source/time/unit metadata.
- Preserve camera availability/metadata without claiming image-based detection unless implemented and evaluated.
- Record ARCore/native pose as unavailable when the bridge is absent.
- Detect stale, missing, contradictory, and poor-quality inputs.
- Produce a versioned position/motion estimate with uncertainty only to the degree justified by available references.
- Replay an event deterministically.
- Run on-device with network disconnected and recover after restart.
- Generate a machine-readable validation report with PASS/FAIL/BLOCKED/NOT TESTED.

**Stop condition:** do not add more modalities until the evidence spine, clock handling, provenance, offline behavior, and baseline validation are reliable. More sensors do not compensate for unreliable fusion.

## 14. Explicit non-goals

This specification does not claim a working LIFEGRID implementation, validated occupant detection, validated room-scale tracking, predictive fire accuracy, medical monitoring certification, safe-route certification, or life-saving outcomes. It does not authorize merge, deployment, external submission, purchasing, or deletion of existing evidence.
