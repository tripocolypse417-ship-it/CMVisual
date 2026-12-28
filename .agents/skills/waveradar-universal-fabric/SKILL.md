---
name: waveradar-universal-fabric
description: Work safely and effectively on WaveRadar's Universal Fabric, WIS, Lebanon digital twin, evidence, memory, agents, and prediction systems.
---

# WaveRadar Universal Fabric Workflow

Use this skill for any substantial WaveRadar repository task.

## 1. Establish the real state

Read the repository's `AGENTS.md`, `waveradar-engine/README.md`, role registry, role prompts, relevant schemas, tests, and current Git history. Inspect open PRs and their base/head relationships. Never assume a historical draft is merged or current.

## 2. Form a bounded task

Write a task envelope containing:
- stable task ID;
- objective and reason for priority;
- exact base commit;
- allowed and forbidden paths;
- dependencies and readiness;
- relevant source references;
- expected artifact;
- acceptance criteria;
- required tests;
- explicit stop conditions.

Do not begin implementation if a prerequisite is missing or the task is not ready.

## 3. Delegate intelligently

Use available Freebuff subagents/workspaces for independent research, architecture review, security review, test design, and implementation. Assign one bounded task per agent. Avoid overlapping file ownership. Keep an integration lead responsible for reconciling outputs. Use independent reviewers who did not implement the change.

Do not maximize agent count for its own sake. Optimize for useful independent work, low duplication, and reviewability.

## 4. Integrate through WaveRadar-owned contracts

Treat `waveradar-engine/agents/roles.json`, `waveradar-engine/agents/prompts.md`, task/result schemas, scheduler, ledger, and verification modules as the intended governance source.

Freebuff is an external execution adapter, not an automatically trusted worker identity. Its generated output is PROPOSAL_ONLY until the required trusted identity, exact diff, tests, CI attestations, and independent review are supplied through the WaveRadar-owned process. Never give Freebuff a private signing key to manufacture trust.

Use Universal Memory for read-only source-backed context where its adapter is present. Never treat an in-memory viewport index as persistent global memory.

## 5. Build knowledge without corrupting evidence

For each finding preserve source, method, event time, observation time, receipt time, knowledge time, geographic scope, uncertainty, and review state where applicable. Keep measured, derived, inferred, predicted, simulated, unknown, and unavailable distinct. Record contradictions rather than silently choosing a preferred source.

Any new relationship or conclusion must cite its parent records. Model consensus is not independent verification.

## 6. Prediction discipline

Every forecast must be versioned and bound to its input records, model, horizon, assumptions, uncertainty, and later outcome. Preserve the original forecast. Evaluate only against validated outcome sources. Prevent future-data leakage. Do not call descriptive error a probability calibration metric unless the statistical method supports that claim.

## 7. Lebanon digital twin discipline

Use Lebanon, Missouri as the first permanent geographic intelligence region. Prioritize stable feature identity, provenance, coordinate reference, temporal versioning, source coverage, and links to WIS/Universal Memory. Public GIS is reference data. Unknown building heights, interiors, occupancy, hazards, and sensor states remain unknown unless supported by evidence.

## 8. Verification

Run exact tests and report observed results. Include failure paths and limitations. Distinguish code/CI success from Android physical-device validation, independent ground truth, and operational qualification.

## 9. Stop conditions

Stop and report BLOCKED if the task requires:
- production credentials or sensitive incident/victim/responder data;
- unavailable source data or an unimplemented service;
- a merge, deployment, purchase, submission, evidence promotion, deletion, or physical equipment action;
- a trust key or authorization that has not been provisioned through a separate reviewed process.

## 10. Deliverable

Return an inspectable diff or artifact, exact verification output, source references, gate statuses, limitations, and the next highest-value safe task. Never substitute a strategy document for an implementation when implementation is authorized and feasible.
