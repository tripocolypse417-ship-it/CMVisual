# WaveRadar virtual lab — experimental

Run `python3 research/virtual_lab/synthetic_regression.py` from the repository root. Uses only the Python standard library.

The deterministic test harness checks synthetic observation provenance, simulated offline queue recovery, deduplication, conflicting-duplicate rejection, ordering, and a rolling temperature forecast against persistence. Output is JSON with a dataset SHA-256 fingerprint.

**Evidence class: SIMULATED ONLY.** This is not Android integration, physical radio testing, WIS integration, real sensor validation, through-wall detection, or life-safety verification. No claims of independent validation.

## Next gates
1. Map actual authorized Android observation exports to the existing WaveRadar provenance schema; do not fabricate server acceptance or calibration.
2. Add real device capture and timestamp/integrity checks; separately test physical offline queue recovery.
3. Wire experimental fusion output into WIS behind evidence labels.
4. Validate predictions on held-out real ground truth, with false-alarm and calibration metrics.
5. Obtain independent laboratory review before operational claims.

Keep this isolated on the research branch until CI, review, and integration requirements are met.
