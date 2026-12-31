# Universal Mind secure workspace invitations

Status: design/implementation gate. This document does not represent a live invitation service.

## Objective

Allow the owner to invite named people into a Universal Mind workspace without exposing owner-private memory, provider credentials, billing controls, or WaveRadar restricted data by default.

## Current verified baseline

The shared-core implementation in PR #163 is owner-only. Its journal, task, memory, and provider-dispatch paths compare the authenticated Base44 user ID with `UNIVERSAL_MIND_OWNER_USER_ID`. The shared journal and task entities also have owner-created-record RLS. There is no verified invitation or workspace-membership endpoint in that baseline.

## Security model

- Workspace membership is distinct from account ownership. An invitation can grant access only to one workspace.
- Roles: `ADMIN`, `COLLABORATOR`, `REVIEWER`, `READ_ONLY`. `OWNER` is not assignable by invitation.
- Default access is workspace-scoped and least-privilege. Owner-private memory, provider credentials, dispatch controls, billing, and restricted WaveRadar data remain excluded unless a separate explicit authorization policy is designed and reviewed.
- Invitees must authenticate and prove control of the exact normalized email address to which the invitation was issued.
- Invitation tokens are generated server-side from a cryptographically secure random source with at least 256 bits of entropy. Only a SHA-256 or stronger keyed digest is persisted; plaintext is returned once to the owner and never logged.
- Tokens are single-use, short-lived (default 48 hours), revocable, and bound to workspace, invitee email, role, inviter, creation time, expiry, and state.
- Redemption must be atomic. Two concurrent redemption attempts must never create two memberships or permit replay.
- All endpoints require authenticated server-side identity, strict input bounds, rate limiting, CSRF/origin protections appropriate to the hosting platform, and no-store responses.
- Audit events record invite creation, delivery handoff, failed redemption reason category, successful redemption, expiry, and revocation without storing plaintext tokens.
- Public signup does not grant workspace access. No universal/shared invite code is permitted.

## Required API contract

1. `create`: owner/admin only; validate workspace membership and role grant; create hashed token; return the plaintext token once.
2. `list`: authorized workspace admins only; return invite metadata, never token/hash.
3. `revoke`: authorized workspace admins only; transition pending invite to revoked.
4. `redeem`: authenticated invitee only; verify email identity, token digest, expiry, pending state, workspace status, and role; atomically consume token and create membership in one transaction.
5. `members`: return only members and role metadata visible to the caller.
6. `remove_member/change_role`: admin-only; prevent removal/demotion of the final owner; audit every change.

## Hard implementation gate

The current shared-core code uses Base44 entities and functions. The inspected implementation does not establish a transactional compare-and-set or transaction spanning invitation consumption and membership creation. A read-then-update sequence is vulnerable to concurrent redemption and is not acceptable for a single-use security token.

Before implementing `redeem`, verify and test a platform primitive that guarantees atomic consumption plus membership creation. If the platform cannot provide that guarantee, use a small owned transactional service/database boundary. Do not silently approximate atomicity with ordinary entity updates.

## Required security tests

- Correct invite + matching verified email succeeds once.
- Wrong email, wrong workspace, malformed token, expired token, revoked token, and unknown token fail closed.
- Replay after success fails.
- Concurrent redemption of the same token produces exactly one membership.
- Role escalation and `OWNER` assignment are rejected.
- Invitee cannot read another workspace or owner-private records.
- Collaborator cannot access provider secrets, dispatch controls, owner settings, or restricted evidence.
- Revocation takes effect immediately for pending invitations.
- Rate limits and generic error responses do not leak token existence.
- Tokens do not appear in logs, analytics, URLs, browser storage, source control, or audit payloads.
- Export/restore preserves membership and audit integrity without exposing token plaintext.

## Release gates

- Unit, integration, authorization-matrix, concurrency, and abuse tests pass.
- Base44 RLS and server-side identity are verified in a deployed test workspace.
- Owner-only baseline regression suite passes.
- Security review approves token lifecycle and atomic redemption.
- Owner explicitly authorizes deployment.

Until every gate passes, UI must say **Invitations unavailable — secure redemption not deployed**. Never display a generated placeholder or pretend invite code.
