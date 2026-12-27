# Lebanon Digital Twin — Temporal Evidence Bridge

**Status:** Draft feature-branch implementation. Read-only projection only.

## Purpose

Connect the canonical WaveRadar event-envelope v1 to the Lebanon digital-twin workspace without changing source evidence or inventing spatial/time alignment. This is the temporal foundation for later incident replay, sensor tracks, verification, and prediction review.

## Contract

- Accepts canonical event-envelope v1-shaped records.
- Preserves the full source envelope in each projection record.
- Requires an explicit `payload.data.twin_region_id = "lebanon-mo-us"` before an event is counted as Lebanon-declared.
- Keeps unassigned events visible as unassigned; it does not geocode or infer regional membership.
- Uses source observation time on the replay timeline only when `observed_clock_domain` is exactly `UTC_UNIX` and the timestamp parses.
- Retains monotonic, hardware, remote, and unknown clock values without converting them to UTC.
- Keeps receipt time separate and uses it only for deterministic arrival ordering.
- Preserves evidence class, integrity state, source identity, parent IDs, and supplied spatial status.
- Rejects malformed records and duplicate event IDs from the projection without mutating the input.

## Deliberate non-claims

A source-provided `CHECKSUMMED` or `VERIFIED` label is preserved, not independently checked by this adapter. A checksum is not physical accuracy. A declared region is not proof that the sensor was physically located there. Missing pose remains unavailable. No occupancy, hazard, prediction, localization, or life-safety state is inferred.

## Acceptance test

Run:

```bash
node scripts/test-lebanon-temporal-evidence-bridge.mjs
```

The test covers UTC-only timeline placement, monotonic-clock preservation, explicit region scoping, duplicate rejection, malformed receipt-time rejection, immutable source envelopes, and fail-closed input shape.

## Next integration gates

1. Reconcile this read-only adapter with the existing WIS replay ledger before wiring it into a live view.
2. Add explicit region association rules backed by authoritative device/incident scope, not payload convenience alone.
3. Verify Core event snapshot pagination and actual Android device ingestion.
4. Build deterministic replay tests for late arrivals, clock uncertainty, conflicts, and multiple sensor tracks.
5. Require physical ground truth and independent review before any accuracy or operational claim.

No merge, deployment, production write, or evidence promotion is included.
