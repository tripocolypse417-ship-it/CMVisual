# Dual Intelligence Task Handoff Protocol

## Required task packet
- task_id and concise objective
- priority and rationale
- owner constraints / prohibited actions
- repository, branch, paths, and exact input commit/hash
- background facts, assumptions, and unknowns
- allowed tools/actions and expiry
- required output artifacts
- acceptance criteria and test commands
- evidence/data classification and handling limits
- reviewer assignment and deadline/cadence
- rollback/recovery plan

## System A → System B
System A sends the smallest reproducible packet: task statement, changed files or patch, input commit, tests already run, logs, design rationale, and unresolved questions. Do not send secrets or claim shared private memory.

## Independent review by System B
System B must inspect the artifacts directly, reproduce relevant checks where possible, identify at least one plausible failure mode, challenge unsupported assumptions, and classify each finding as blocker, major, minor, or informational. It must not rubber-stamp.

## Reconciliation
System A records each finding, evidence, disposition (accepted/rejected/deferred), rationale, and any follow-up test. Disagreement remains visible until resolved. The task is not PASS while a blocker remains open.

## Return packet
- conclusion and confidence basis
- findings with file/line references
- commands and exact test results
- changed artifact hashes/commit
- unresolved risks and owner decisions
- permission revocation/expiry status
- next bounded task

## Human gate
No merge, deploy, release, external submission, purchase, destructive data operation, credential action, or protected-rule change without explicit owner authorization.
