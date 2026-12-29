# WaveRadar Model Router — policy specification

Status: design only. No provider is activated by this document.

## Routing sequence
1. Classify task, data sensitivity, required tools, risk, latency/cost ceiling, and whether independent review is mandatory.
2. Select the least-privileged eligible model/runtime with verified capability and terms.
3. Route primary implementation to System A; route high-impact claims, architecture decisions, safety/evidence conclusions, and critical code to System B for independent review.
4. Use Gemini/Hermes only for bounded specialist tasks with explicit inputs/outputs and scoped access.
5. Require human approval for protected actions regardless of model confidence.

## Work classes
- ARCHITECTURE: System A drafts; System B independently challenges; owner decides protected product direction.
- IMPLEMENTATION: System A or scoped specialist works on isolated branch; System B reviews changed files and tests.
- EVIDENCE: preserve original data; independent reviewer checks provenance, method, uncertainty, and claim boundaries.
- PREDICTION: require calibrated evaluation, horizon-specific metrics, uncertainty, drift monitoring, abstention, and out-of-distribution handling.
- SECURITY/PRIVACY: least privilege; independent threat review; no secrets sent to models.
- COMMERCIAL/GRANTS: research and prepare drafts only; no external representation or submission without owner approval.

## Fail-closed behavior
If identity, model version, permissions, tool capability, data rights, or provider terms are unknown, route to read-only analysis or BLOCKED. Never silently fall back to a model with broader access. Never silently switch simulated data into a measured-data path.
