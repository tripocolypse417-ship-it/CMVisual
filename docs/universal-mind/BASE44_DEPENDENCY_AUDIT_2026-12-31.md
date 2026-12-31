# Universal Mind — Base44 Dependency Audit

**Audit date:** 2026-12-31  
**Audited source:** PR #163 head `2b2cf774360ad9efddde335bddea102c722ba4c7`  
**Audit method:** Git tree inspection plus direct source reads of package manifest, browser client/auth context, server functions, and existing portability roadmap.  
**Status:** Static source inspection only. No runtime, deployment, data export, or live authorization test was performed.

## Executive finding

**Base44 is a hard runtime dependency in the current Universal Mind implementation.** The dependency is not limited to the editor or UI builder. It is embedded in browser authentication, server-side identity, persistence, entity permissions, and secret injection.

The correct near-term strategy is not a wholesale rewrite. It is to isolate these dependencies behind contracts, build a replacement service and data store, then migrate and verify parity before switching clients.

## Confirmed dependency map

| Area | Evidence in audited source | Coupling | Required replacement |
|---|---|---|---|
| Browser application | `package.json`: `@base44/sdk`, `@base44/vite-plugin` | SDK and build-plugin dependency | Remove SDK from domain/UI; use versioned owner API. Replace Vite plugin only after checking its actual build behavior. |
| Browser auth | `src/api/base44Client.js`; `src/lib/AuthContext.jsx` | `createClient`, Base44 app params, `auth.me()`, Base44 login/logout redirects, Base44 axios utility and public-settings endpoint | OIDC-compatible identity adapter plus Universal Mind-owned authorization. Preserve native Android login behavior deliberately; do not assume browser flow works in Capacitor. |
| Board | `base44/functions/universalMindBoard/entry.ts`; `UniversalMindBoardMessage` entity | Base44 request identity, entity filter/create, entity RLS | Owner API + PostgreSQL repository + explicit authorization checks. |
| Memory | `base44/functions/universalMindMemory/entry.ts`; `UniversalMindMemory` entity | Base44 request identity and entity CRUD | Owner API + PostgreSQL repository; preserve LOCAL_ONLY and memory provenance rules. |
| Tasks | `base44/functions/universalMindTasks/entry.ts`; `UniversalMindTask` entity | Base44 request identity and entity CRUD | Owner API + transactional task repository and audit events. |
| Provider dispatch | `base44/functions/universalMindInvokeProvider/entry.ts`; `UniversalMindDispatchAudit` entity | Base44 request identity, server environment secrets, audit entity writes | Owner-controlled secret injection + provider adapters + transactional dispatch audit/quota reservation. |
| Provider status | `base44/functions/universalMindProviderStatus/entry.ts` | Base44 auth and server environment secret availability | Independent health checks; distinguish key presence from verified provider health. |
| Entity security | `base44/entities/UniversalMind*.jsonc` | Base44 RLS and platform entity lifecycle | Database constraints plus server-side resource authorization. Test cross-account denial and privilege escalation. |
| Deployment | `base44/config.jsonc`, Base44 function layout, `@base44/vite-plugin` | Platform-specific function deployment and configuration | Containerized API process, versioned migrations, independent deployment config and documented secrets contract. |

## Confirmed provider design

The provider gateway currently declares hosted adapters for OpenAI, Anthropic, Google Gemini, Perplexity, DeepSeek, Qwen, Mistral, NVIDIA NIM, Cohere, xAI, and Moonshot. Provider transport is implemented in the Base44 server function, not as a fully portable independently deployable service. The provider registry and routing contracts in `src/lib/` are useful reusable foundations, but must be checked for browser/server boundary leaks before extraction.

Do not treat a provider listed in code as connected, credentialed, healthy, qualified, or available to the owner.

## Existing assets to preserve

- `src/lib/universalMindProtocol.js`
- `src/lib/universalMindAdapterContract.js`
- `src/lib/universalMindProviderRegistry.js`
- `src/lib/universalMindRoutingPolicy.js`
- `src/lib/universalMindMemoryPolicy.js` / `base44/shared/universalMindMemoryPolicy.js` (confirm exact current location and duplication before moving)
- Existing contract and policy tests under `scripts/test-universal-mind-*.mjs`
- Existing provider-independence roadmap and shared-board architecture docs
- PR #163 as the preserved owner-private implementation baseline

Do not duplicate or replace these modules before checking the existing Agent Fabric and Unified Knowledge Orchestrator integration points.

## Highest-risk migration traps

1. **Identity migration:** Base44 user IDs are platform-scoped. Establish a durable owner principal mapping before changing auth. Never equate a new OIDC subject with the old owner ID without an explicit verified mapping.
2. **RLS replacement:** Base44 entity RLS currently contributes to isolation. A new API must enforce authorization server-side and at the database boundary; hiding UI controls is insufficient.
3. **Atomicity:** Invitation redemption, membership creation, dispatch quota reservation, and audit writes require transactions/constraints. Do not recreate them as read-then-write sequences.
4. **Secret migration:** Provider keys must be re-entered or securely migrated into an owner-controlled secret store. Never export them into Git, browser bundles, or ordinary database backups.
5. **Evidence preservation:** Keep source IDs, record timestamps, provenance, schema versions, digests, and ownership relationships. No destructive cutover until record parity is independently reconciled.
6. **Android auth:** The current AuthContext deliberately treats native Capacitor as unauthenticated. Design a mobile-compatible authentication flow instead of silently removing this branch.
7. **Build tooling:** The Base44 Vite plugin may inject app metadata or alter builds. Inspect generated output before removing it; do not infer it is unused from the package manifest alone.

## Recommended implementation sequence

1. Add a dependency boundary and contract tests while the existing Base44 implementation continues to work.
2. Implement an independent backend with OIDC-compatible identity, owner authorization, PostgreSQL migrations, append-only event/audit records, and provider adapters.
3. Implement export/import for structured records and blobs; compare counts, ownership, relationships, and checksums.
4. Run both systems in a test environment; prove read/write parity and backup restoration.
5. Move one low-risk subsystem first (for example, board journal), then tasks, memory, provider status, and provider dispatch.
6. Remove Base44 client/auth/function dependencies only after independent sign-in, authorization, data round-trip, Android behavior, and restore tests pass.
7. Demonstrate operation with Base44 unavailable before calling the migration complete.

## Explicit non-claims

This audit does not establish:
- that all data is currently exportable;
- that a complete backup exists or has been restored;
- that the owner has verified control of every third-party account, domain, key, or billing profile;
- that any independent backend exists or is deployed;
- that Base44 has been removed;
- that provider credentials or providers are connected;
- that the current implementation has passed live authorization or disaster-recovery testing.

**Current gate: PORTABILITY INCOMPLETE — BASE44 AUTH, DATA, FUNCTIONS, AND SECRETS ARE STILL RUNTIME DEPENDENCIES.**
