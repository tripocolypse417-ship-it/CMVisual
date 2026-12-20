# OmniFusion quality gates

All targets below are proposed research benchmarks, not demonstrated performance or life-safety certification.

| Gate | Acceptance evidence |
|---|---|
| Software | All research contracts and relevant integration tests pass on recorded commit |
| Provenance | Every displayed observation has source, timestamp, evidence class and lineage; missing metadata fails closed |
| Acquisition | Repeatable authorized device sessions with raw exports and documented missing samples |
| Spatial accuracy | Report median, p95 and maximum position error against independent surveyed ground truth, stratified by environment |
| Timing | Report p50/p95/p99 end-to-end latency and clock uncertainty |
| Resilience | Test offline capture, restart, replay, duplicate handling and network recovery; no silent evidence loss |
| Prediction | Held-out scenario evaluation, calibration, false alarms and missed events against independent truth |
| Human factors | Representative responder usability tests; unknown areas never presented as safe |
| Security | Threat model, access isolation, dependency review and adversarial input tests |
| Release | Independent review, applicable standards assessment and explicit authorization; no automatic operational promotion |

## Execution policy
Prioritize the weakest failing dependency. Record exact commit, test command, results and blockers. Synthetic tests cannot establish physical accuracy. Public data licensing and partner authorization must be verified before ingestion. No spending, Super, unauthorized access, merge or deployment under this research scope. Advance independent unblocked work when a physical or external dependency blocks progress.
