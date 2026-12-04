# Detection recovery and open-source evaluation — 2026-12-04
Status: research-only; no validated human detection or rescue-grade claims.

## Existing implementation audit (main)
- src/hooks/useObjectDetector.js: COCO-SSD MobileNet v2, 0.25 candidate threshold; nearest-center association; assumed 90° field of view, apparent pixel motion converted to a speed-like value, no metric depth; frame errors ignored. Raw camera data is measured, semantic classifications are model-derived/inferred. No blanket threshold increase: sweep on development recordings, freeze before holdout.
- src/hooks/useSensorBridge.js and useDetectionEngine.js: numeric coercion allows null/empty values to appear as zeros; bridge requires both range and bearing and cannot represent a legitimate presence-only provider separately. Arrival time must not substitute for source acquisition time. Separate unavailable, valid empty frame and scored presence. Audit downstream consumers before changing fields.
- src/pages/Home.jsx: inspect cross-sensor angle association; missing angles must not default to zero or corroborate a target. Require common calibrated frame, clocks and explicit compatible observations.
- src/hooks/useEvaluationMetrics.js: several checks pass with no measurements, no calibration or missing fields. Separate availability, software integrity and physical performance.
- src/lib/validationMetrics.js: numeric null coercion and index pairing require separate regression fixes and traceable paired measurements.
- Preserve PR #94 fusion and issue #99 boundaries. No direct changes to operational HUD in this draft.

## Candidate portfolio (no third-party code imported)
| Candidate | Role | Gate |
|---|---|---|
| Existing COCO-SSD | frozen RGB baseline | same recorded clips and model version |
| https://developers.google.com/edge/mediapipe/solutions/vision/object_detector | EfficientDet-Lite0/1 native offline RGB | bundle verified model, test phone cold start in airplane mode |
| https://github.com/FoundationVision/ByteTrack | tracker comparator | ID switches and missed track segments; no physical motion claim |
| https://github.com/erogluyusuf/WiFi-Sensing-Radar | Sentinel RSSI baseline | authorized fixed link, interference controls; no localization or stationary guarantee |
| https://github.com/ujjwal-manot/CSI-Sentinel-v5.0 | CSI/NLOS research | reproduce on licensed recordings before hardware |
| https://github.com/xyanchen/WiFi-CSI-Sensing-Benchmark | SenseFi RF model benchmark | check dataset task matches presence; no conversion of activity accuracy into presence accuracy |
| https://github.com/espressif/esp-csi | physical CSI acquisition | compatible loaned/owned ESP32 and authorized test network; record firmware and raw CSI |
| https://github.com/ruvnet/RuView | experimental CSI signal processing | disable simulated fallback; validate raw capture independently; no vital or pose claims |
| https://github.com/PreSenseRadar/OpenRadar | TI mmWave processing | suitable radar hardware; calibrated range/angle; evaluate static people and clutter |
| https://pmc.ncbi.nlm.nih.gov/articles/PMC13568036/ | smoke-domain IR/thermal annotated data | confirm dataset rights, modality and held-out scenes |
| SmokeNav / RescueVision | exploratory | verify exact upstream repository, license, data, reproducibility before use |

Before importing anything, pin commit and model hashes, verify code, weights, data licenses and attribution, dependencies/security, and commercial distribution terms separately. No paid purchase or external data collection implied. No unauthorized scanning or covert human monitoring. All volunteer records require consent and minimization.

## First implementation
Run: node scripts/test-presence-benchmark.mjs
The dependency-free evaluator takes an explicit trial manifest and one detector's outputs. Manifest fields: id, truthRef, environmentId, sessionId, condition, present (boolean), evidenceClass (PHYSICAL or SIMULATED). Outputs: trialId, detectorId, status (SCORED or UNAVAILABLE), score (number 0..1 only when scored). Caller supplies detectorId, threshold, evidenceClass. One score per predeclared episode; score aggregation and time window must be locked per detector before holdout. Missing outputs count as abstentions, not true negatives. Mixed evidence, unknown or duplicate trials, invalid scores and absent truth references fail closed. Results remain UNVALIDATED. A truth reference is not proof of independence or correctness. No runtime provider or detector is implemented here.

## Experiment protocol
1. Freeze trial IDs, expected duration and independent human-presence labels before looking at outputs; use consenting participants and time-synchronized independent reference. Include empty rooms, seated/stationary and moving people, multiple persons, partial occlusion, device movement, fans, pets, hot objects and safe controlled visibility. No live-fire testing without qualified facility supervision.
2. Split development and locked holdout by environment, person and capture session; no adjacent-frame leakage. Run every candidate on identical eligible trials with recorded hashes, settings, device and time. Do not tune on holdout. Report hardware coverage, unavailable fraction, sensitivity, specificity, precision, false alerts, missed positives and condition counts. The evaluator does not enforce partition disjointness or truth provenance authenticity; review these separately before interpreting results.
3. Compare paired detector outcomes with uncertainty intervals and environment/session-clustered analysis. Report latency p50/p95, resource use, and track ID switches separately. Presence scores are not localization or identity. Test absolute spatial errors only against surveyed ground truth and calibrated transforms.
4. Proposed initial screening targets, not certification: sensitivity >=95%, precision >=95%, specificity >=99%, explicitly report coverage; p95 alert latency <=1 s; p90 metric position error <=0.5 m only in separately calibrated location trials. Define minimum samples and confidence bounds before testing. For example zero misses in 59 independent positives gives an approximate one-sided 95% lower sensitivity bound of 95%; clustered episodes reduce effective sample size. No promotion based on a small perfect run.
5. Evaluate baseline vs camera alternative first (existing phone), recorded CSI second (no purchase), actual CSI/radar/thermal only as equipment available. Add two drone sources after each is characterized; common failure modes do not constitute independent corroboration.
6. Next implementation: strict typed ingress and presence-only channel; camera offline adapter; calibration-gated camera geometry and track association; fail-closed evaluation UI. Keep shadow mode and explicit rollback. No merge/deployment or historic evidence relabeling until review, physical tests and safety gates.

## Evidence limits
Contract fixtures are synthetic. No physical results, improvement percentages, operational detection, through-wall localization or physiology demonstrated. External papers and project claims are not WaveRadar validation.

## Numeric ingress follow-up (same draft)
- sensorNumbers.js accepts finite numbers and explicit decimal numeric strings only; null, empty, booleans, arrays, objects and hexadecimal strings are unavailable. Polar legacy channel requires nonnegative range and 0–360-degree bearing; signed-angle providers require an explicit adapter. Presence-only providers are not yet supported by this channel.
- useSensorBridge rejects invalid polar rows, records rejectedDetectionCount and detectionFrameState; no source timestamp fallback to receipt time. These diagnostics are not yet surfaced in the HUD. A rejected or empty array is not proof of absence. useDetectionEngine checks geometry again and preserves unknown optional metrics and movement.
- validationMetrics uses the same strict numeric parser. Index pairing and clock-domain validation remain unresolved; no historical metrics changed.
- 31 synthetic numeric/metric regression assertions added; 21 parser/polar checks executed in authoring runtime. CI must verify all 31 and existing suites before review.
- Home.jsx still contains null-to-zero and uncalibrated cross-sensor association; do not treat its corroboration as independent verification. Next separate slice: suppress uncalibrated association, preserve image-only observations, introduce presence-only provider and explicit availability state in UI. No merge or deployment.
