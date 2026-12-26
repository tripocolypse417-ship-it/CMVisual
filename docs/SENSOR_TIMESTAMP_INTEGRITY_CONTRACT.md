# WaveRadar sensor timestamp integrity — executable contract

Status: engineering-only. Synthetic checks do not constitute physical validation.

## Rules
1. Compare source timestamps only to a now-value from the same monotonic clock domain and boot/session identity.
2. Reject absent, zero, negative, future, nonfinite, or mismatched-clock timestamps before converting nanoseconds to milliseconds.
3. Never clamp a negative age to zero. Mark the sample UNAVAILABLE with a machine-readable reason.
4. Preserve original nanoseconds, domain, boot/session ID, raw source and receipt timestamps.
5. Distinguish supported, permission-granted, registered, sample-received, fresh, calibrated, integrity-checked and independently-validated.
6. Invalid or unavailable measurements must never be used as live position or as measured support for a prediction.

## Deterministic reference tests (Python 3 standard library)
Run: `python3 tests/sensor_timestamp_contract.py`

The reference checks do not exercise the Android bridge. Android instrumentation must later verify SensorEvent.timestamp against SystemClock.elapsedRealtimeNanos, including reboot, sleep, permissions and registration behavior.

## Acceptance gates
- All synthetic cases pass.
- Native Android measurement and registration paths implement identical validation.
- Regression suite passes on the actual build.
- Independent physical timing/pose reference is acquired before claiming validation.
- No merge/deploy until review.
