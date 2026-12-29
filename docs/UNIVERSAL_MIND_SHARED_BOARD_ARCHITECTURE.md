# Universal Mind shared board in WIS

**Status:** Shared-board and task-queue service code is implemented on the feature branch. It is not deployed or live-verified.

## Runtime architecture

- WIS journal messages are persisted through `universalMindBoard` into the owner-private `UniversalMindBoardMessage` entity.
- The browser no longer stores the journal in `localStorage`. It refreshes the server board and task queue every 20 seconds while the page is open.
- Board records are owner-scoped, created through an authenticated server function, bounded by protocol/channel/kind/body/source-reference validation, and immutable after creation through the declared entity permissions and API surface.
- Task records are persisted through `universalMindTasks` into the owner-private `UniversalMindTask` entity. The API supports list, create, and bounded status/assignment/result updates with record-ownership checks.
- The queue currently supports owner-authored tasks and manual status transitions. It does not autonomously dispatch tasks to model providers or claim agent execution.
- Persistent working memory remains in the separate `UniversalMindMemory` store; journal messages and tasks are not silently promoted to memory.
- Both services require an authenticated session and exact match to server secret `UNIVERSAL_MIND_OWNER_USER_ID`. Missing owner configuration fails closed.
- The board and task service do not send data to hosted providers. Provider dispatch remains separately gated and disabled unless explicitly enabled server-side.
- UI refresh is polling-based, not push/websocket synchronization. A new page load or a second authenticated device reads the same owner-scoped server records once deployment is correctly configured.

## Protocol and evidence integrity

- Messages are validated against `src/lib/universalMindProtocol.js` before persistence.
- Actor identity on persisted messages is bound to the authenticated user by the server; the client cannot choose another actor.
- Evidence classes and test statuses are labels, not proof. A message does not make a claim measured or independently validated.
- Task status is coordination metadata, not proof that a task was executed or independently verified.
- The journal and task queue are not approved incident evidence repositories or operational command channels.

## Required deployment verification

1. Configure `UNIVERSAL_MIND_OWNER_USER_ID` with the exact Base44 account user ID.
2. Provision `UniversalMindBoardMessage` and `UniversalMindTask` entities and deploy the two functions alongside the existing memory/provider functions.
3. Verify owner-only reads and writes with the authorized account.
4. Verify a second authenticated device can read a created message and task.
5. Verify an unrelated authenticated account receives HTTP 403 and cannot read, create, update, or enumerate owner records.
6. Verify board message updates/deletes are denied by entity permissions.
7. Verify task state changes are bounded and cannot modify another owner's records.
8. Verify missing owner configuration returns 403 and does not expose data.
9. Verify no hosted provider request occurs from journal or task actions.

## Remaining limitations

- Base44 deployment, entity provisioning, live RLS enforcement, and cross-device round-trip have not been performed or verified.
- Polling is 20-second best-effort refresh; there is no websocket/push channel or conflict resolution layer.
- No agent-to-agent execution, automatic task routing, task leases, retry scheduler, or distributed worker is active.
- The task API is a human-controlled queue, not an autonomous agent workforce.
- Backups, retention, export controls, and formal audit retention are deployment governance work.
- Provider credentials, live provider health, and independent model evaluations remain unconfigured/unverified.

## Protected boundaries

No merge, deployment, provider-account linking, purchase, external submission, deletion of valuable evidence, secret disclosure, or physical-equipment control without explicit owner authorization. Provider credentials must never be placed in messages, browser storage, source control, or logs.
