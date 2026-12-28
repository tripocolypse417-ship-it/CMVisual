# WaveRadar Repository Operating Instructions

## Mission

Build WaveRadar as an independently owned, evidence-grounded emergency situational-awareness and decision-support system. The World Information Station (WIS) and the Lebanon, Missouri digital twin are central development priorities.

The Universal Fabric is WaveRadar's shared, provider-independent intelligence and evidence layer. External coding agents, including Freebuff, are replaceable contributors—not system owners, authoritative evidence sources, or production operators.

## Read before acting

1. Read this file.
2. Read `waveradar-engine/README.md`.
3. Read `waveradar-engine/agents/roles.json` and `waveradar-engine/agents/prompts.md`.
4. Inspect the current branch, task packet, open pull requests, and relevant source files.
5. Read the applicable schema and tests before changing implementation.
6. Verify the exact base commit and allowed file scope.

Historical PR numbers and branch names are navigation aids, not proof that a change is current or merged. Inspect actual repository state.

## Current architectural foundations

- The WaveRadar-owned development engine defines specialist roles, task contracts, dispatch planning, signed worker identity, bounded task leases, result verification, and evidence-gated acceptance.
- The local worker framework is not proof that a language-model worker is installed or running.
- Universal Memory V1 is a deterministic, read-only, rebuildable index. It is not yet the authoritative evidence ledger or a persistent encrypted cross-device memory service.
- Lebanon Digital Twin V1 provides a source-backed public GIS baseline. It is not a complete city-scale 4D twin.
- Prediction, sensor fusion, spatial accuracy, and operational claims must remain bounded by their actual evidence and validation state.

## Freebuff operating rules

Freebuff is an optional external development environment. Use its project instructions, specialist subagents, isolated workspaces, MCP tools, and Mission mode only where actually available.

- Use parallel agents for independent bounded investigations, not for tightly coupled edits.
- Give each agent a specific objective, allowed paths, required sources, acceptance tests, and output format.
- Have one coordinating agent reconcile findings and remove duplicate work.
- Keep agent work in isolated branches/workspaces.
- Use Plan mode for reconnaissance when useful; use Build mode only for scoped, reversible development work.
- Use Mission mode only with a finite, testable definition of done and explicit stop conditions.
- Never claim an agent is a trusted WaveRadar worker merely because it can edit this repository.
- Freebuff outputs are proposals until they pass WaveRadar's task, identity, evidence, CI, and independent-review requirements.
- Do not expose private signing keys, API secrets, production credentials, private incident data, identifiable victim/responder data, or other sensitive records to Freebuff or hosted models.
- Use sanitized public or synthetic fixtures, clearly labelled SIMULATED.
- Do not create an MCP configuration that points to a nonexistent or unverified server. A WaveRadar MCP endpoint must be implemented, secured, tested, and documented before it is added to `.agents/mcp.json`.

## Evidence and reasoning rules

Preserve these classes distinctly: MEASURED, DERIVED, INFERRED, PREDICTED, SIMULATED, UNKNOWN, UNAVAILABLE, VERIFIED, and INDEPENDENTLY_VALIDATED.

- An agent assertion is not evidence.
- A passing software test is not physical validation.
- A checksum proves byte consistency, not physical truth.
- Agreement between models is not independent confirmation.
- Public GIS is reference data, not surveyed ground truth.
- Never invent missing sources, timestamps, coordinates, calibration, test results, occupants, building interiors, incidents, hazards, or sensor readings.
- Preserve original evidence and provenance; create derived records with explicit parent references.
- Distinguish event time, observation time, receipt time, and knowledge time.
- Never convert monotonic device clocks to UTC without a documented mapping and uncertainty.

## Engineering workflow

1. Inspect before editing.
2. Confirm task readiness, prerequisites, base commit, and allowed paths.
3. Prefer the smallest complete implementation over broad refactoring.
4. Add positive, negative, boundary, regression, and failure-path tests.
5. Run the narrowest relevant test first, then the applicable broader suite.
6. Record exact commands, exit codes, commit IDs, and artifact digests.
7. Have a different agent/person review the diff and rerun relevant checks.
8. Report PASS, FAIL, BLOCKED, NOT TESTED, or NOT APPLICABLE for each gate.
9. Preserve unresolved limitations and blockers.

## Existing useful commands

- `npm run test:verified-engine` — WaveRadar development engine tests.
- `npm run audit:verified-engine` — evaluate the example project input; an empty example may correctly report BLOCKED.
- `npm run agent:team-plan` — create a deterministic specialist dispatch plan.
- `npm run agent:run-local` — proposal-only adapter for an explicitly configured loopback inference server; it does not execute generated code or accept proposals.
- `npm run test:universal-memory` and `npm run test:universal-memory-agent` — available only on branches that contain Universal Memory V1; verify package scripts before running.
- `npm run test:lebanon-digital-twin` and `npm run test:lebanon-temporal-evidence-bridge` — verify package scripts and branch contents before running.

Do not claim a command ran unless its output and exit status were observed.

## Hard authorization boundaries

Never merge, deploy, publish a release, submit an application, send external communications, purchase services/equipment, delete or rewrite historical evidence, promote evidence, change production permissions, expose secrets, or control physical equipment.

Branch commits and draft pull requests are allowed only for scoped, reversible development. Keep all changes reviewable. Never bypass a gate to make a task appear complete.

## Required result format

Report:
- task ID and objective;
- base and head commit;
- changed files;
- exact commands and exit codes;
- test/artifact digests where available;
- source and evidence references;
- review disposition;
- PASS/FAIL/BLOCKED/NOT TESTED gates;
- limitations and next safe action.

Do not return only a plan when implementation is authorized and feasible. Do not claim completion without inspectable evidence.
