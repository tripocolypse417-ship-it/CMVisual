# Lebanon building registry — implementation contract

## Purpose

The Lebanon digital twin now has a source-scoped canonical registry builder for the Microsoft/Esri and OpenStreetMap reference-footprint collections. It creates a stable in-memory record identity without pretending that two similar polygons from different providers are the same physical building.

## Identity and versioning

- Registry identity is `normalized-source-name:source_id`.
- Provider identities are never merged automatically.
- Duplicate identities within a provider are quarantined in full; the registry does not choose a winner.
- Each record carries provider source ID, source version/timestamp where available, retrieval timestamp, license, rights state, and a deterministic geometry comparison token.
- The geometry token is a compact non-cryptographic comparison fingerprint. It is not a checksum, signature, or evidence-integrity digest.
- Original provider geometry and attributes are copied into an isolated, deeply immutable record.

## Unknowns and evidence posture

Height, floors, occupancy, use, roof type, entrances, interior topology, and structural system are explicit `null` values. A footprint is not evidence of those properties.

Every record remains `REFERENCE_DATA` / `UNVERIFIED`. Structural GeoJSON validity is not positional validation, source completeness, or independent verification. Registry counters intentionally report zero geometry-validated and zero independently validated records.

Malformed geometry, missing source identity, invalid source collection metadata, and duplicate source identities are quarantined with explicit reasons.

## Rights and storage boundary

The registry is a session-only, in-memory view. It performs no database writes, local storage writes, offline caching, or redistribution. Each record retains the source rights state; `persistence_allowed` is true only when the source metadata explicitly says true. The current City GIS and ODbL footprint sources remain blocked from persistence pending rights review.

This registry does not itself grant permission to persist or commercialize source data. Any future storage adapter must call the fail-closed rights authorization for the exact intended use before writing, and must have its own tests proving the actual write path is blocked when permission is absent.

## Acceptance boundary

The current implementation establishes deterministic source identity, duplicate quarantine, geometry structural checks, provenance fields, explicit unknowns, and immutable in-memory records. It does **not** establish one record per real-world building, building completeness, current positional accuracy, 3D geometry, occupancy, operational suitability, or independent validation.
