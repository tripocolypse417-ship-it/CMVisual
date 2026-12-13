# WIS global overhaul — proposed engineering baseline
Status: development, not operationally qualified.
## Architecture
WIS is the shared geographic and temporal intelligence backbone for mobile, command, Guardian X, apparatus, robotics and EMS. Use interchangeable adapters, local-first caches, scoped agency authorization and append-only observation provenance.
## Delivery gates
1. Android: reproducible lockfile, clean install, existing regression checks, APK compilation, signing continuity, handset installation and offline recovery.
2. Address-to-map: public geocoder, explicit ambiguous/no-result states, WGS84 geometry, source attribution, cached map with freshness and offline status.
3. Resource discovery: geographic uncertainty-aware catalog queries, deduplication, capability and coverage metadata; catalog entries never imply live access.
4. Collection/parser: public weather and alerts first; authorized agency feeds only with verified incident scope. Schema validation, units, event and receipt times, coordinate frames, source IDs, bounded input, quarantine malformed records.
5. Chief UI: isolated concurrent incidents, selectable layers, freshness, evidence gaps, accessible map and timeline. No unverified victim or safe-route assertions.
6. Fusion/prediction: separate measured, derived, inferred and simulated layers; prospective holdout evaluation, calibrated uncertainty and independent challenge.
7. Edge resilience: durable local queue, idempotent server receipts, conflict quarantine, explicit stale state and recovery tests.
8. Public safety exchange: agency agreements, least privilege, expiration, revocation and audit. No blanket emergency access or private device scanning.
9. Lab: independent physical reference measurements, traceable calibration, negative results and intended-use-specific qualification.
10. Expansion: partner-funded hardware and pilots; no paid commitments, production releases or protected merges without applicable authorization.
## Acceptance
Each increment must have source, tests, reproducible results, known limitations and rollback. Missing evidence is unknown, not absence of a hazard or person. Research and business workflows run in parallel; no self-certification. Proposed latency targets require measurement. Public catalog module is not a live collector.
