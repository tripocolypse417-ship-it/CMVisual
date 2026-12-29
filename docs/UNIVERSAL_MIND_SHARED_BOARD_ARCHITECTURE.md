# Universal Mind shared board in WIS

**Status:** V1 interface and local protocol foundation on `feature/universal-mind-shared-core-v1`. Not deployed; not a live multi-provider system.

## WIS entry point

The WIS footer links to `/universal-mind`. The page provides channel navigation, a message composer, a local journal view, participant connection status, governance notes, and task/storage status.

## Truthful runtime behavior

- Owner-authored messages are validated against `src/lib/universalMindProtocol.js`.
- The initial journal is stored in this browser's localStorage on this device only.
- ChatGPT is labeled as the current session, not as an authenticated API adapter.
- Claude and Gemini are explicitly shown as not connected.
- No AI-to-AI messages, tasks, provider connections, server persistence, or synchronization are fabricated.
- Browser-local journal storage is not suitable for incident-critical records and is not a backup.

## Core contract

The protocol defines stable actor attribution, channels, message kinds, evidence classifications, test statuses, source references, sensitivity, and protected actions. Only the human owner identity may author an approval-decision record. This is a client-side contract check, not a substitute for server-side authentication and authorization.

## Next required work

1. Authenticated server-side identity and authorization.
2. Append-only durable journal with concurrency control, audit trail, backups, and retention policy.
3. Agent gateway adapters for OpenAI, Anthropic, and Google; verify each with authenticated round-trip tests.
4. Shared memory integration with the existing Universal Memory V1 rather than a duplicate memory store.
5. Task queue integration with the existing Universal Agent Team / Agent Fabric.
6. Source-linked evidence and review workflows.
7. Offline-aware synchronization and conflict resolution.
8. Mobile/desktop usability, security review, automated tests, and deployment approval.

## Protected boundaries

No merge, deployment, provider-account linking, purchase, submission, deletion, secret access, signing-key rotation, or physical-equipment control without explicit owner authorization. Provider credentials must never be placed in messages, browser storage, source control, or logs.
