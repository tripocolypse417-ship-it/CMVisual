# Unified emergency intelligence acceptance contract
Status: proposed engineering requirements; not operationally qualified.

All interfaces consume one versioned incident snapshot with incident identity, coordinate frame, event time, knowledge time, source lineage, uncertainty and authorization scope. Preserve measured, derived, inferred, predicted and simulated classes. Unknown is never safe by default.

## Required end-to-end scenarios
| Scenario | Acceptance evidence |
|---|---|
| Cooperative hazard observation | Authorized observation propagates to affected roles with identical event identity; duplicates do not create extra hazards |
| Communications partition | Local operation preserves original events; reconnect is idempotent; stale remote state is visibly marked |
| Conflicting observations | Contradictions remain visible; no unsupported certainty; independent challenge and evidence request recorded |
| Victim hypothesis | Candidate distinct from corroborated and independently verified; no unsupported diagnosis |
| Route change | Expired or contradicted route hypothesis withdrawn; human authority retained |
| Responder distress | Authorized distress event prioritized, acknowledgment tracked, missing acknowledgment visible; no false delivery claim |
| EMS handoff | Minimum necessary role-scoped data, source and timestamp retained |
| Chief replay | Knowledge-time replay reproduces information available at decision time, including later corrections separately |
| Sensor failure | Capability, permission, sample, pose and accuracy states separated; unavailable sources never fabricated |
| Simulation | Synthetic events isolated from operational views and qualification evidence |

## Closure
Require deterministic software regression, clean locked build, measured latency and delivery reliability, fault injection, role isolation, independent physical reference and human-factors evaluation. Report p50/p95 latency, missed and false alerts, stale-state exposure, recovery time, workload and uncertainty calibration with denominators and conditions. No operational or lifesaving claims before independent acceptance. Reuse existing Fabric, OMEGA, WIS, Guardian X and evidence ledger; no parallel engine. Preserve no-merge/no-deploy/no-purchase boundaries.
