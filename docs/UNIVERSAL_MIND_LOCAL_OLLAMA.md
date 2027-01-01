# Universal Mind local Ollama enrollment

## Implemented
- Dependency-injected local Ollama adapter implementing the existing adapter contract.
- Loopback-only HTTP endpoint validation; no public/LAN endpoint enrollment.
- Exact model inventory and digest check before health checks and each inference.
- Digest mismatch blocks with `REQUIRE_REQUALIFICATION`.
- Non-streaming generation, bounded output tokens, timeout/abort handling, and usage metadata.
- Redirects are rejected; response bodies are capped at 2 MiB and malformed JSON is rejected before use.
- Provider inventory tests enforce unique IDs and keep local Ollama outside the hosted dispatch allowlist.
- Existing adapter normalization marks output `PROPOSED` and `requiresVerification: true`.

## Owner-provided Android/Termux observation
- Runtime: Ollama local API.
- Model: `qwen2.5:0.5b`.
- Digest: `a8b0c51577010a279d933d14c2a8ab4b268079d44c5c8830c0a93900f1827c67`.
- `GET /api/tags` returned HTTP 200 with the model and digest.
- `POST /api/generate` returned `done: true`, response `READY.`, and timing metadata.
- Observed call took about 7.68 seconds including model load; exact prompt adherence was partial.

These are owner-provided device observations, not CI evidence or independent qualification.

## Boundaries
- Default endpoint is `http://127.0.0.1:11434`; only localhost, IPv4 loopback, or IPv6 loopback are accepted.
- Keep Ollama bound to loopback. Never expose port 11434 to the internet or an untrusted network.
- This adapter is not yet wired into the Universal Mind Android UI or a native Capacitor bridge. The existing Android app can use a hosted WebView URL; a cloud-hosted backend cannot reach the phone's loopback Ollama endpoint.
- Browser/WebView-to-Termux reachability is unproven. Android loopback access must be implemented and tested through a native Capacitor bridge, with strict loopback-only networking; do not route this call through the hosted Base44 function.
- CORS, Android cleartext policy, app lifecycle, and process-death recovery remain untested.
- Do not send project, personal, biometric, location, incident, or emergency-response data until the local trust boundary and data policy are reviewed.
- Output is an untrusted draft, not ground truth, evidence, dispatch guidance, or an operational command.

## Qualification
- Local API inventory: observed PASS (owner-provided).
- Basic generation: observed PASS (owner-provided).
- Automated adapter tests: authored; latest hardening changes await a CI run.
- Repeatability, adversarial/safety evaluation, sustained latency, thermal/battery behavior, offline restart, independent validation: NOT TESTED.
- Model qualification: NOT QUALIFIED.
- Operational use: PROHIBITED.
- Unqualified disposition: `DRAFT_ONLY_REQUIRES_REVIEW`.

The expected digest is a required value supplied by trusted host configuration; this change does not persist a provider connection or automatically enroll a device. The current adapter is a guarded transport component, not an end-to-end Android integration. A matching digest establishes model identity only, not model quality. Any digest change requires requalification under R007.
