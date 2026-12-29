# First Joint Assignment — Runtime and Evidence-Fabric Readiness Audit

Status: proposed first assignment; read-only until a separate implementation task is approved.

## Objective
Independently assess the current CMVisual/WaveRadar runtime and evidence architecture, then produce one prioritized, testable plan for a genuinely functioning owner-controlled multi-model orchestration layer. The Lebanon, Missouri digital twin remains the primary program backbone.

## Inputs
- Repository: tripocolypse417-ship-it/CMVisual
- Baseline: current main branch at assignment start; record exact commit SHA before review.
- Existing operating policy: docs/WAVERADAR_INTEGRATED_PROGRAM_OPERATING_SYSTEM.md and docs/WAVERADAR_WORKFLOW_AND_OWNER_CONTROL.md
- Existing runtime: src/lib/operationalRuntime.js and associated capability/data-contract modules
- Existing model registry: base44/entities/ModelAdapterRegistry.jsonc
- This AI orchestration specification under docs/AI_ORCHESTRATION/

## System A deliverables
1. Map existing runtime, evidence, model-adapter, and workflow components.
2. Identify reusable code versus missing orchestration capabilities.
3. Propose minimal owned architecture and versioned schemas.
4. Define deterministic tests for routing, permissions, provenance, review independence, timeouts, provider failure, and safe fallback.
5. Produce an implementation plan on a separate branch only after the read-only assessment is reviewed.

## System B deliverables
1. Independently inspect the same baseline and this specification.
2. Challenge the architecture and threat model.
3. Identify hidden dependencies, false independence, permission escalation, data leakage, and unsafe fallback paths.
4. Propose a smaller or safer design where appropriate.
5. Return a finding register with severity, evidence, and reproducible checks.

## Acceptance gates
- PASS: exact baseline SHA recorded; current implementation mapped; no unsupported capability claims; threat model and failure modes documented; tests are executable and deterministic.
- BLOCKED: provider integration, credentials, model versions, legal terms, or user approvals are unavailable.
- FAIL: any secret exposure, silent privilege escalation, untracked external data transfer, false evidence promotion, or bypass of owner approval is found.
- NOT TESTED: any device-backed, external-provider, or live multi-agent behavior that cannot be exercised in the current environment.

## Scope exclusions
No merge, deployment, production activation, model account connection, paid API, external submission, credential provisioning, or access-control mutation. Do not modify historical evidence or the existing installed app.
