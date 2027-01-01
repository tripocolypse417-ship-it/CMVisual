# Universal Mind persistent memory — implementation slice

## Scope
This slice adds a persistent, owner-private memory store to the WaveRadar Base44 application source. Authorized agents using the same owner account can read the same workspace memory through the backend function. It is not a team-sharing feature and it is not an incident-evidence repository.

## Security boundary
- Entity reads, creates, and updates are restricted to the record creator (created_by_id == user.id).
- The backend function requires an authenticated app user and uses user-scoped entity SDK calls only; it does not use service-role data access.
- No provider connector, model API, credential, or external egress is used.
- Every record is stamped LOCAL_ONLY; this endpoint does not provide an export action.
- Content, tags, provenance, and pagination inputs are bounded.
- Archiving is soft-state; this endpoint does not delete memory records.
- The entity and function are source-only in this pull request. They are not installed in the live app and no Base44 function deployment has occurred.

## Data model
UniversalMindMemory stores typed entries: FACT, DECISION, PREFERENCE, PROCEDURE, and PROJECT_CONTEXT. Classification is explicit: PUBLIC, INTERNAL, CONFIDENTIAL, or RESTRICTED. Egress is LOCAL_ONLY by default and forced to LOCAL_ONLY on create.

## API actions
- list: owner-scoped page of ACTIVE or ARCHIVED entries; optional exact type filter.
- create: validated memory insert.
- update: bounded content/metadata patch.
- archive / restore: reversible status changes.

## Important limitations
- This is persistent storage plumbing, not semantic/vector retrieval.
- No cross-user/team access, embedding, automatic memory extraction, provider dispatch, or model integration is enabled.
- The app's existing custom-auth and entity RLS configuration must be verified in a live, isolated test before activation.
- The function's source has not been deployed or runtime-tested; contract tests cover the pure validation policy only.
- Owner workspace records should not be populated with secrets, credentials, raw incident video, biometric records, or safety-critical live operational state.
