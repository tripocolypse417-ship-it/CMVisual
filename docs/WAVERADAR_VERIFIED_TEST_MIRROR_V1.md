# WaveRadar Verified Test Mirror v1

**Status:** Research implementation on an isolated branch. Not merged or deployed.  
**Purpose:** Provide a repeatable, inspectable software test mirror that permits development to advance without fabricating field evidence.

## Operating model

1. Preserve source events and their original provenance.
2. Validate envelope structure, source identity, clock semantics, evidence class, integrity state and canonical payload digest.
3. Run deterministic unit, regression, replay and fault-injection tests in an isolated environment.
4. Emit a machine-readable report with PASS, BLOCKED or FAIL outcomes and explicit reasons.
5. Let development agents propose and implement bounded changes on isolated branches.
6. Require independent checks and human review before any merge; deployment and operational promotion remain separate approvals.

## Evidence rules

- MEASURED, DERIVED, INFERRED, PREDICTED, SIMULATED, UNKNOWN and UNAVAILABLE are never interchangeable.
- SIMULATED fixtures can verify software behavior only. They cannot become ground truth.
- A digest match proves byte/content consistency for the defined canonicalization, not truth, accuracy, provenance authenticity or calibration.
- A VERIFIED integrity flag is accepted only as an upstream assertion in this local mirror; the mirror does not independently authenticate the issuing service.
- Missing source time, unknown clock domain, missing digest or non-verified integrity blocks evidence admission.
- A passing mirror result is not spatial validation, independent validation, operational readiness or life-safety certification.
- Operational eligibility is hard-coded false in v1.

## Agent roles

| Agent | Allowed work | Forbidden work |
|---|---|---|
| Evidence Auditor | Inspect provenance, timestamps, hashes, schema drift and contradictions; produce reason-coded findings | Rewrite source evidence or upgrade evidence class |
| Test Designer | Generate deterministic test cases and fault scenarios, labeled as simulated | Present fixtures as real observations |
| Implementation Builder | Implement bounded changes on isolated branches; add tests and documentation | Merge, deploy, submit, buy, delete evidence or control equipment |
| Independent Reviewer | Re-run checks, inspect diffs, challenge assumptions and report residual risk | Approve its own implementation as independent validation |
| Release Gatekeeper | Compare acceptance criteria with attached CI and review evidence | Override failed/blocked gates or authorize deployment |

Agents must report the exact commit, files changed, commands run, exit codes, artifact references, test scope, limitations and unresolved blockers. If a check was not run, report NOT TESTED.

## Status semantics

- **PASS:** all checks in the declared software gate passed.
- **BLOCKED:** no structural failure was established, but required evidence or prerequisites are missing.
- **FAIL:** one or more deterministic integrity or software checks failed.
- **NOT TESTED:** no execution evidence exists for the relevant gate.

These statuses apply only to the named gate. A PASS in one gate never propagates to another gate.

## v1 implementation

- `src/lib/verifiedTestMirror.js`: dependency-free event checks and deterministic batch summary.
- `src/lib/verifiedTestMirror.test.js`: regression tests for valid envelopes, simulated evidence, missing time, tampered payloads, malformed source identity and batch outcomes.
- `scripts/run-verified-test-mirror.mjs`: JSONL runner that emits a machine-readable report.
- `test/fixtures/verified-test-mirror/`: explicitly simulated fixture data.
- `.github/workflows/verified-test-mirror.yml`: pull-request CI gate and report artifact.

## Current limitations and next gates

This v1 does not connect to WaveRadar Core, upload device data, authenticate enrollment tokens, validate the full JSON Schema, reconstruct a 4D scene, prove sensor accuracy, or synchronize a physical HUD. It deliberately does not change production evidence or operational state.

Next development increments:
1. Bind the mirror to the canonical event schema using a dependency-free full schema validator or a pinned, reviewed validator.
2. Add immutable raw-byte evidence references and server digest cross-checks.
3. Add deterministic event ordering, late-arrival tests and dual-mode replay.
4. Add contract tests against a non-production Core endpoint with test credentials only.
5. Add device upload tests using the real Android device; retain BLOCKED until an actual upload is observed.
6. Add scene-revision consistency tests for WIS and HUD.
7. Keep independent spatial ground-truth trials as a separate physical validation gate.

No production writes, deployments, merges, or operational promotion are performed by this mirror.
