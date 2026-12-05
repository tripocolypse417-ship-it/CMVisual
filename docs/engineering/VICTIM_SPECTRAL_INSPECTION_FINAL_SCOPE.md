# WIS multispectral victim inspection — final research milestone

Status: proposed acceptance scope, not implemented or validated. Builds on draft PRs #94 and #72 and the research victim display projection. No merge or deployment.

## User experience
Select a responder-assigned opaque rescue track in the WIS digital twin to open a full-screen inspection workspace. Preserve selected track and time when switching views; return to the same incident map. Show neutral, faceless geometry only when supported by evidence; otherwise show an unavailable state. Facial injuries are represented by localized evidence markers, not identity reconstruction. No real patient data in the prototype.

Controls:
- Imaging channel selector/slider: RGB, near infrared, thermal, depth, radar-derived spatial evidence, and explicitly labeled registered fusion. Enable only channels with authorized, relevant, current data. These are discrete modalities, not a continuous physical spectrum.
- Frequency band slider in Hz, constrained by the selected signal's sample rate, bandwidth and validated operating range. Separate mechanical displacement, acoustic pressure, electromagnetic carrier and electrical potential. Do not treat these as interchangeable.
- Motion amplification slider, with numerical gain and original signal available. Amplification changes presentation, not measurements.
- Time scrubber and wall opacity controls; unknown geometry remains unknown.
- Evidence panel: waveform, frequency spectrum, amplitude and units, sampling rate, observation time, source, calibration, uncertainty, quality and evidence class. Render localized overlays only with traceable spatial registration. Otherwise use a nonspatial chart.
- Respiratory and cardiac estimates remain research-only; medical device readings remain distinct from remote estimates. Never infer death, injury diagnosis, oxygen saturation or internal anatomy from missing signals.

## Sequence
1. Truth gates and authorized acquisition, including per-source freshness and clock/frame alignment.
2. Controlled human-presence detection and tracking with independent reference measurements, consent and approved research protocol.
3. Body geometry and physiological signal characterization against reference equipment.
4. Final milestone: synchronized, privacy-preserving spectral and frequency inspection, with explicit unavailable states and replay.
5. Independent evaluation and release review; no operational promotion without trusted authorization.

## Acceptance
- Missing, stale, conflicting, unregistered, out-of-band and simulated data are unmistakably distinguished.
- No synthesized optical, thermal, body or vibration image is represented as a measured view.
- Track switch clears previous victim evidence; timestamp and coordinate lineage remain intact.
- Spectral estimates require appropriate sampling, anti-aliasing, windowing and artifact evaluation. Reference tests include known tones, noise, motion contamination and missing intervals. Report frequency resolution and estimation error; avoid extrapolation.
- Compare breathing/heart-rate research estimates against synchronized independent references and report error, coverage, false detections and failure conditions. No target value is assumed from a population average.
- Evaluate against controlled wall materials, occlusion, movement and sensor dropout; no unauthorized sensing.
- Access control, data minimization, retention, audit and independent physical validation are release blockers.
- No operational medical diagnosis, autonomous action or life-safety claim. Preserve existing fail-closed capability policy.
