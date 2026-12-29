# Universal Mind provider connection plan

## Provider coverage
The server-side connection inventory covers all 13 registry providers: OpenAI, Anthropic, Google Gemini, Perplexity, DeepSeek, Qwen, Mistral, NVIDIA NIM, Cohere, xAI, Meta Llama, Microsoft Phi, and Moonshot Kimi.

## Credential handling
Credentials are read only from server-side environment secrets. They are never stored in entity records, returned to the browser, written to logs, or sent to another provider. The authenticated status endpoint reports only whether a credential is present. It does not test the credential or send data externally.

## Required secret names
- OPENAI_API_KEY
- ANTHROPIC_API_KEY
- GOOGLE_AI_API_KEY
- PERPLEXITY_API_KEY
- DEEPSEEK_API_KEY
- QWEN_API_KEY
- MISTRAL_API_KEY
- NVIDIA_NIM_API_KEY
- COHERE_API_KEY
- XAI_API_KEY
- META_LLAMA_API_KEY
- MICROSOFT_PHI_API_KEY
- MOONSHOT_API_KEY

## Local and hosted distinction
Qwen, Mistral, NVIDIA NIM, Llama, and Phi may be deployed locally or through hosted inference depending on the selected distribution. A local model is not connected merely because a provider API key exists. Its runtime endpoint, network boundary, model/license, hardware, and health must be separately verified.

## Activation sequence
1. Owner adds credentials through the application's server-side secret manager.
2. Status endpoint confirms presence without revealing values.
3. Provider-specific health checks authenticate using minimal metadata-only requests.
4. Adapter is enabled only after successful health check, capability declaration, model/version identification, timeout/rate-limit handling, and audit logging.
5. Routing remains disabled until egress policy and approval binding are enforced server-side.
6. Project, restricted, biometric, and safety-critical data remain local-only unless a separate owner-approved, audited policy explicitly permits otherwise.

## Current state
This commit adds a credential-presence inventory only. It does not perform provider authentication, send API requests, dispatch prompts, or enable a provider. No credentials have been supplied or deployed. This is intentionally fail-closed.
