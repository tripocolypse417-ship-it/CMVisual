# Security Policy

## Scope

This policy covers security vulnerabilities in the CMVisual repository and its associated WaveRadar application code. It does not imply that the software is certified, production-hardened, or suitable for life-safety use.

## Reporting a vulnerability

Please do not disclose suspected vulnerabilities, exploit details, credentials, personal data, or sensitive operational information in a public issue, discussion, pull request, or commit.

Use GitHub's private vulnerability reporting / security advisory feature for this repository if it is available. If that feature is not available, contact the repository owner through a verified private channel before sharing technical details. Do not assume that a public issue is a confidential reporting channel.

When reporting, include:
- A concise description of the affected component and potential impact.
- The affected version, commit, branch, or deployment, if known.
- Reproduction steps or a minimal proof of concept that does not access real user data or disrupt services.
- Any mitigations already applied.

Do not include live credentials, private keys, signing material, access tokens, personal information, or real incident data. Redact sensitive values and use synthetic examples.

## Response expectations

Reports will be triaged as resources permit. No response-time or remediation-time guarantee is made by this policy. Please allow the owner an opportunity to investigate and coordinate a fix before public disclosure.

## Security boundaries

- Never test against systems, accounts, devices, or data without authorization.
- Do not attempt denial of service, destructive testing, persistence, privilege escalation against real accounts, or exfiltration.
- Do not publish exploit code or sensitive findings before coordinated disclosure.
- Security reports and fixes must preserve evidence provenance and must not convert simulated or inferred results into measured or validated claims.

## Project status

WaveRadar / CMVisual is a research and development project. A security policy is not evidence of an independent security assessment, certification, or operational readiness.
