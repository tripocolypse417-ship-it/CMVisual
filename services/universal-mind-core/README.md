# Universal Mind Portable Core

First independent application-service slice. It uses standard Web Request/Response APIs and has no Base44, cloud, or AI SDK imports.

## Included
- Owner-gated service for private memories, tasks, and events.
- Fail-closed injected authentication and persistence contracts.
- Volatile in-memory repository for tests only.
- PostgreSQL schema with owner-scoped keys, LOCAL_ONLY memory egress, non-operational task constraint, append-only event trigger, and RLS defense in depth.

## Test
Run from repository root: `node services/universal-mind-core/scripts/test-service.mjs`. No package install required.

## Production blockers — do not misrepresent this as production-ready
1. Implement signed-token verification against a configured issuer/audience and map verified subjects to an immutable owner principal.
2. Implement PostgreSQL repository using parameterized SQL and set `SET LOCAL app.owner_id` only after server authentication, within every transaction.
3. Use a runtime database role that does not own tables and does not have BYPASSRLS; apply migrations with a separate role.
4. Implement owner bootstrap, key recovery/rotation, rate limiting, redacted logs, backup/restore, and deployment hardening.
5. The in-memory repository is volatile, not canonical persistence or a backup.

## API
- `GET /health`
- `GET/POST /v1/memories`
- `GET/POST /v1/tasks`
- `GET/POST /v1/events`

All versioned endpoints require the authenticated immutable owner principal. Invitations, collaborators, destructive operations, and provider dispatch are intentionally out of scope for this first slice.
