# Freebuff Integration Guide

**Status:** Project onboarding and workflow instructions only.  
**Integration class:** Optional external development adapter.  
**WaveRadar authority:** The repository's own task, evidence, memory, and verification contracts.

## What this enables

Freebuff can read the repository's root `AGENTS.md` and project skill, work directly in the checked-out project, use its available specialist subagents and isolated workspaces, and execute bounded development tasks. Freebuff's Mission mode can be used for finite tasks with checkable acceptance criteria.

This guide does not claim that Freebuff is already connected to a WaveRadar MCP service or trusted as a WaveRadar worker.

## Start safely

1. Open the WaveRadar repository in Freebuff Desktop or the supported local project workspace.
2. Confirm the checked-out branch and commit before editing.
3. Confirm that `AGENTS.md` is loaded.
4. Read `waveradar-engine/README.md`, `waveradar-engine/agents/roles.json`, and `waveradar-engine/agents/prompts.md`.
5. Start with a read-only reconnaissance mission.
6. Use separate workspaces/branches for independent work.
7. Require exact diffs and actual test output.
8. Return changes as a reviewable branch or patch; do not merge or deploy.

## Recommended first Freebuff mission

**Objective:** Reconcile the WaveRadar-owned agent engine (#150/#152 work), Lebanon digital-twin foundation (#156), temporal bridge (#157), and Universal Memory (#158) without merging or deploying anything.

**Work packages:**
- Inspect each PR's base/head relationship and identify the canonical integration sequence.
- Inspect role registry, task/result schemas, scheduler, signed worker identity, ledger, and verification flow.
- Inspect Universal Memory's current read-only adapter and enumerate the exact missing persistence/authentication interfaces.
- Identify the smallest provider-neutral adapter contract that can accept external agent proposals without granting evidence or operational authority.
- Propose a test matrix for duplicate tasks, conflicting outputs, replayed results, missing provenance, unauthorized roles, and service unavailability.
- Have an independent reviewer challenge the findings.

**Acceptance:** A source-referenced integration report, proposed interface/schema, bounded implementation plan, and executable tests if a safe implementation is possible. Do not call the external Freebuff agent a trusted WaveRadar worker unless cryptographic identity and authorization are independently established.

## MCP integration policy

Freebuff supports custom MCP servers configured in `.agents/mcp.json`. Do not add that file until a WaveRadar MCP server actually exists and passes security and contract tests.

The intended future server should expose narrow tools such as:
- read-only search of approved Universal Memory records;
- retrieval of task-scoped context;
- submission of an agent proposal;
- retrieval of task status and review disposition;
- retrieval of public/sanitized project metadata.

It must not expose:
- unrestricted database access;
- production write operations;
- evidence promotion;
- secret retrieval;
- merge/deploy/release actions;
- sensitive incident, victim, or responder data by default.

The server must authenticate callers, authorize each operation, validate schemas, rate-limit requests, log audit metadata without logging secrets, and fail closed. Proposal submission must not change authoritative memory or evidence state.

## External data and privacy

Before sending repository content to a hosted model, inspect Freebuff's current privacy, retention, model-routing, and advertising disclosures. Use public/sanitized code and fixtures. Do not send credentials, private keys, production data, confidential incident records, identifiable victim/responder data, or other sensitive information.

## Current known command surface

On branches containing the WaveRadar verified development engine:
- `npm run test:verified-engine`
- `npm run agent:team-plan`
- `npm run agent:run-local`

The local inference adapter only accepts loopback endpoints and returns proposals; it does not run generated code, modify repository files, sign worker results, or accept proposals. A local model server must be installed and started separately.

On branches containing Universal Memory V1, verify the package scripts before using:
- `npm run test:universal-memory`
- `npm run test:universal-memory-agent`

## Truth boundary

A Freebuff response is not a verified WaveRadar result. A generated patch is not accepted code. A passing unit test is not physical validation. A task is complete only when its exact acceptance criteria, provenance, tests, and independent review are satisfied.
