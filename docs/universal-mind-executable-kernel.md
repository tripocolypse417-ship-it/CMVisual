# Universal Mind executable orchestration kernel

## Scope
This change adds a portable, dependency-injected orchestration kernel above individual projects and providers. It coordinates:

1. Goal intake and task construction with a caller-supplied unique `attemptId` per execution attempt
2. Owner authorization
3. Policy/plan evaluation
4. Capability selection
5. Execution through an injected executor
6. Independent verification through a separate verifier interface
7. Append to an injected event journal
8. Write a verification record to an injected collective-memory interface
9. Checkpoint-based recovery that quarantines interrupted work instead of replaying it

## Security and evidence boundaries
- Owner authorization must be supplied by a trusted identity adapter. The kernel does not authenticate identities.
- Policy must explicitly return `status: PASS` and `dispatchAuthorized: true`; otherwise execution is blocked.
- The independent verifier is a required, separate dependency. Its identity and method are recorded.
- All model/executor output remains `PROPOSED`; verification does not make it operationally eligible.
- Recovery never automatically replays interrupted work; valid journals with incomplete checkpoints return `REVIEW_REQUIRED`, not `PASS`.
- Event, checkpoint, and memory identifiers are scoped by `goalId` plus `attemptId` to prevent collisions across retries.
- The kernel does not perform external operational actions.

## What this does not prove
- PostgreSQL or other durable persistence is not implemented by this change.
- Event journal durability, transactionality, cryptographic chain integrity, and restart survival depend on a production event-store adapter and are not proven here.
- Collective memory durability, access controls, retrieval quality, and cross-project consistency depend on a production memory adapter and are not proven here.
- Production identity authentication, capability health checks, provider qualification, Android integration, and deployment are outside this kernel.
- The included in-memory checkpoint store is test-only and volatile.

## Acceptance
The included tests exercise successful orchestration, owner-policy denial, policy denial, independent verification, event/memory writes, interrupted-work quarantine, and event-integrity failure. GitHub Actions results are the CI evidence; this document is not a claim of production readiness.
