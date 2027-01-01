# Universal Mind Collaboration Planner

## Purpose

The collaboration planner converts an already validated task and a set of already configured adapter records into a deterministic assignment plan. It is a policy/planning layer, not a provider executor.

## Assignment contract

- Exactly one selected primary provider.
- One to five independent reviewers, each from a distinct provider ID different from the primary.
- Reviewers must pass the existing routing policy for the task's data class, egress policy, required capabilities, authentication, enabled state, health, and execution boundary.
- By default, reviewers must advertise structured-output capability.
- Duplicate adapters for the same provider do not count as independent reviewers.
- The plan is blocked if the primary is ineligible or the requested minimum number of independent reviewers cannot be met.

## Safety contract

Every returned plan has `dispatchAuthorized: false` and `operationalEligible: false`. A plan is only `PLAN_READY_FOR_OWNER_REVIEW`; it is not a dispatch instruction or authorization. Owner approval, runtime dispatch controls, audit persistence, provider execution, output verification, and evidence qualification remain separate required stages.

Safety-critical tasks remain non-operational. Restricted and safety-critical data continue to follow the routing policy's local-only rule. This planner does not override routing decisions.

## Independent review behavior

The primary assignment asks for an initial answer with assumptions, evidence, uncertainty, and limitations. Reviewer assignments ask for independent challenge: factual errors, missing evidence, alternative explanations, and safety/policy violations. The planner does not send the primary answer to reviewers; the caller must implement a blind-first review flow if it wants to reduce anchoring.

## Validation

Run:

```sh
npm run test:universal-mind-collaboration-plan
```

The test covers multi-provider diversity, duplicate-provider rejection, unhealthy reviewer rejection, missing structured-output capability, restricted-data routing, unknown primary selection, invalid reviewer bounds, and the non-dispatch/non-operational invariants.

## Not yet implemented

- Actual parallel provider calls or retries.
- Blind-first orchestration and controlled reveal of the primary answer.
- Durable assignment/result/event journal integration.
- Reviewer scoring, consensus, disagreement resolution, or model qualification updates.
- Live authenticated provider checks and end-to-end integration tests.

These are explicit implementation gaps, not implied capabilities.
