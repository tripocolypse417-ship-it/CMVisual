# Universal Mind provider connections

## Implemented hosted adapter gateway
The server-side `universalMindInvokeProvider` function now contains concrete request/response adapters for 11 hosted APIs:
- OpenAI
- Anthropic
- Google Gemini
- Perplexity
- DeepSeek
- Qwen (DashScope compatible endpoint)
- Mistral
- NVIDIA NIM
- Cohere
- xAI
- Moonshot Kimi

The adapters normalize messages and text responses, bound prompt size and output tokens, apply a 30-second timeout, and return a normalized result marked `PROPOSED` and `requiresVerification: true`.

## Local model targets
Meta Llama and Microsoft Phi are represented in the provider registry but are not wired to a hosted gateway. They require a separately installed local inference runtime, verified endpoint identity, network isolation, model/license review, and health checks. They are not counted as live connections.

## Authentication and egress controls
- Every invocation requires an authenticated Base44 user.
- Provider credentials are read only from server-side environment secrets.
- The browser never receives provider credentials.
- The gateway accepts only requests explicitly labeled `dataClass: public` and `egressApproval: PUBLIC_DATA_ONLY`.
- Requests marked project, restricted, or safety-critical are rejected.
- Requests are bounded to 24 KB, 20 messages, 8 KB per message, 1,024 output tokens, and a 30-second timeout.
- No provider request is made by the status endpoint.
- No prompts or credentials are written to application logs by this function.
- A user-provided public classification is an explicit owner attestation, not automatic data-loss prevention. Do not enter private, WaveRadar project, personal, biometric, location, incident, or emergency-response information in the public test console.
- Provider outputs are untrusted suggestions. They are not evidence, ground truth, or operational instructions.

## Anthropic / Claude adapter details
- Uses the Anthropic Messages API at `https://api.anthropic.com/v1/messages`.
- Default model is the pinned model ID `claude-sonnet-5-6`; changing it requires a new qualification record and model-digest capture under Provider Registry V3.1. The model ID was checked against Anthropic's current model documentation on 2026-12-31.
- Sends `anthropic-version: 2026-10-21` and the API key in `x-api-key`.
- For organization-scoped Developer API keys, configure the optional server secret `ANTHROPIC_WORKSPACE_ID`; workspace-scoped keys can omit it.
- The adapter extracts text blocks and preserves the returned model ID and usage metadata. This remains a code-level contract until a real authenticated request and health check pass.

## Required server secrets
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `ANTHROPIC_WORKSPACE_ID` (optional; required for organization-scoped Developer API keys)
- `GOOGLE_AI_API_KEY`
- `PERPLEXITY_API_KEY`
- `DEEPSEEK_API_KEY`
- `QWEN_API_KEY`
- `MISTRAL_API_KEY`
- `NVIDIA_NIM_API_KEY`
- `COHERE_API_KEY`
- `XAI_API_KEY`
- `MOONSHOT_API_KEY`

Meta Llama and Microsoft Phi require local inference configuration, not these hosted secrets.

## Activation status
Code-level adapters are implemented but no provider is considered connected until its server secret is configured and a real health/invocation test succeeds. No credentials have been supplied or installed by this change. API calls can incur provider charges; the UI sends a request only after the owner explicitly submits the public test form. Provider rate limits, entitlements, available model IDs, regional endpoint variations, and API version changes must be verified at activation.

## Not implemented yet
- Automated multi-model fan-out, arbitration, or synthesis.
- Server-side connection records, provider health probes, rate-limit budgets, cost controls, and durable request audit trail.
- Project-data egress approval binding and data-loss prevention.
- Local inference endpoint enrollment for Llama/Phi and self-hosted models.
- Independent model evaluation or replacement/cutover.
- Any operational/incident-critical use.
