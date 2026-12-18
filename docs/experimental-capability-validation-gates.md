# Parallel experimental validation tracks

Research only. CI passing does not validate rescue capability.

| Track | Experiment | Fault injection | Evidence gate |
|---|---|---|---|
| OmniFusion 4D | Calibrated, synchronized sensor fusion compared with surveyed ground truth | Sensor loss, clock skew, occlusion, drift | Pre-registered position and latency errors, independent replication |
| Active sensing | Compare evidence-request policy to fixed and random baselines | Unavailable sensors, delayed or contradictory observations | Measured uncertainty reduction without overconfidence |
| Multi-drone and robot | Simulator-first coverage and operator override | Lost link, GPS loss, low battery, geofence boundary | Safety review, authorized controlled testing |
| Guardian X HUD | Human-factors trials with evidence source, age and uncertainty | Smoke-like visibility, stale data, conflicting warnings | Timed task metrics and independent review |

Shared synthetic incident: dispatch -> address and floor plan -> authorized sensor capture -> local event journal -> 3D model update -> HUD -> network interruption -> deterministic replay -> provenance export. Preserve measured, derived, inferred, and simulated classifications. No inference becomes a verified detection. Record PASS, FAIL, or INDETERMINATE with raw data, ground truth, calibration, revision and reviewer.

CI is a software gate only. Physical measurements, independent replication and regulatory/operational approvals remain separate.