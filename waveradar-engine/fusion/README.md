# WaveRadar deterministic fusion kernel v1

This is the first executable fusion slice for the Verified Development Engine. It is a deterministic, provider-neutral library built with Node.js built-ins and the existing canonical event-envelope conventions.

## Run

\`\`\`bash
node --test waveradar-engine/fusion/test/*.test.mjs
\`\`\`

## Contract

The kernel accepts canonical observation envelopes and only admits records that meet all of these conditions:

- event type is \`OBSERVATION\` and an incident ID is present;
- source identity is available, preferring physical device ID over adapter/source ID;
- observation and receipt timestamps are valid RFC3339 values;
- clock domain is reconciled to UTC Unix time and clock uncertainty is within the configured bound;
- observation is fresh and not implausibly future-dated;
- evidence class is exactly \`MEASURED\` and integrity state is exactly \`VERIFIED\`;
- raw payload reference and SHA-256 digest are present and not duplicated in the batch;
- payload contains a typed assertion with subject, predicate and value.

The output groups exact assertions by incident, subject and predicate. It reports single-source support, multi-source support, or conflict. It never averages values, chooses a winner in a conflict, or manufactures a confidence score.

## Important limitations

- Different source or device identifiers do not prove statistical, physical or organizational independence. Independent-source validation requires a separately governed source registry and field protocol.
- A matching assertion from multiple sources is not proof of truth.
- The kernel does not implement sensor adapters, model calls, coordinate transforms, calibration, probabilistic fusion, prediction, persistent event streaming, WIS/HUD integration, or operational decision authorization.
- Unit-test fixtures are synthetic and explicitly marked as such. Passing tests establish software behavior only, not sensor accuracy or field performance.
- The kernel is not a production or life-safety system. \`operational_eligible\` is always false.

## Next integration gates

1. Validate every incoming envelope against the canonical schema before this kernel.
2. Connect a read-only event source and preserve raw evidence outside the fusion result.
3. Add a governed source/device registry to evaluate independence rather than assuming it.
4. Add deterministic replay and fault-injection benchmarks against versioned datasets.
5. Independently review the implementation and run the repository CI before any integration proposal.
