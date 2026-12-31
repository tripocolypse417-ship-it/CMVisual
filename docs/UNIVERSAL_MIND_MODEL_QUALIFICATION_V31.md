# Universal Mind — Model Qualification and Artifact Identity (Registry V3.1)

## Governing policy
- Phase-out decision: wilson_95_lower_bound >= phase_out_threshold.
- Unqualified output: DRAFT_ONLY_REQUIRES_REVIEW.
- Evaluation records must store the exact model artifact digest.
- Routing rule R007: model_digest_mismatch -> REQUIRE_REQUALIFICATION.
- Default phase-out threshold: 0.95, unless a stricter task-specific threshold is approved.

## Statistical gate
Use the lower endpoint of the two-sided 95% Wilson score interval, with z = 1.959963984540054. A raw observed pass rate is not sufficient. For n trials and observed proportion p:

    denominator = 1 + z^2/n
    center      = p + z^2/(2n)
    margin      = z * sqrt(p(1-p)/n + z^2/(4n^2))
    lower       = (center - margin) / denominator

Zero trials, invalid counts, missing evidence, or a lower bound below threshold cannot qualify a model. Evaluation records require held-out dataset identity/version/digest, run ID, evaluator version, model digest, success/trial counts, and independent reviewer evidence.

## Model identity
The digest supplied to this policy must be computed by a trusted evaluator over the complete reproducibility identity available for the model: weights/artifact bytes, quantization, tokenizer, runtime/build, adapter version, and relevant inference configuration. The system must not accept a model-provided or user-entered label as proof of artifact identity. This repository policy module does not itself calculate cryptographic digests or attest that a supplied digest was honestly computed.

Persist the digest with every evaluation record. Never overwrite old evaluations when the artifact changes; append a new evaluation tied to the new digest.

## R007 routing behavior
If the current model digest differs from the digest attached to its qualification record:
1. Reject the adapter for qualified routing.
2. Emit REQUIRE_REQUALIFICATION with rule ID R007.
3. Do not reuse prior qualification or silently substitute another provider.
4. Keep any output draft-only and require human review until requalification passes.

A missing digest or qualification record is unqualified, not a match. Such a model may be considered only for explicitly authorized non-operational research/owner-review tasks; its outputs remain DRAFT_ONLY_REQUIRES_REVIEW.

## Output and safety
Even a statistically qualified model does not receive operational authority. Qualification supports a bounded phase-out decision only; all outputs continue to require normal task-specific evidence, safety, privacy, and human review. Synthetic fixtures validate code paths only and are not model-performance evidence.

## Implementation boundaries
The qualification module is pure policy. A trusted evaluation runner, immutable persistence, secure digest computation, and production routing integration remain separate implementation requirements. No provider connection, external dispatch, model replacement, merge, or deployment is authorized by this specification.
