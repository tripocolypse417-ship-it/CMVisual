# Universal Mind PostgreSQL persistence

Adds server-side adapters for a caller-supplied node-postgres-compatible pool:
- Append-only event journal with transaction-scoped advisory locking, serialized SHA-256 hash chaining, event-ID idempotency, and full-chain verification before each append.
- Collective-memory records with canonical JSON digests and idempotent writes.
- Durable checkpoints keyed by goal and explicit attempt ID; interrupted work is listed for review, never replayed automatically.

## Host integration
1. Provision PostgreSQL 14+ in an approved environment.
2. Apply migrations/20270102_universal_mind_persistence.sql with the host migration runner.
3. Supply an already configured pg.Pool to createPostgresUniversalMindPersistence(pool).
4. Pass returned events, memory, and checkpoints into createUniversalMindKernel.
5. Verify the event journal during startup and recovery; block on invalid integrity.

No connection string, credential, or provider secret is stored in this repository or client bundle. Runtime database permissions must deny UPDATE and DELETE on event and memory tables. This migration does not create database roles because role names and grants belong to deployment governance.

Checkpoint writes accept only the initial INCOMPLETE state; completion requires a structured result and atomically sets the completion timestamp. The schema rejects inconsistent state/timestamp/result combinations. This prevents callers from inserting an already-complete checkpoint without a completion record.\n\nHash chaining detects row-level mutation during verification but does not defend against a privileged administrator rewriting the entire chain. External anchoring, signatures, independent backups, and retention controls remain future controls.

Evidence status: source, schema, and disposable PostgreSQL 16 integration workflow are present. CI exercises actual PostgreSQL concurrency, duplicate-write behavior, pool-restart persistence, checkpoint transitions, and tamper fail-closed behavior. This is not a production database connection or production security review. Crash recovery of a running host process, backup/restore, role grants, external hash anchoring, and deployment remain NOT TESTED.
