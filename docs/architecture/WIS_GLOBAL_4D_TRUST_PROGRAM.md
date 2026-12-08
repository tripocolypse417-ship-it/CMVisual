# WIS global 4D world model and investigation trust program
Status: PROPOSED / research-only; stacked on #115. Reuse the existing observation contract, native journal, authenticated Core receipts and unified incident read model. No second authoritative ledger. No live network scanning, personal surveillance, production deployment or safety claims.

## Architecture
- Global context: OGC 3D Tiles/CesiumJS for streamed render derivatives; Overture maps (per-theme license and lineage), USGS 3DEP, authorized BIM/IFC and CityGML for geometry. Start one rights-cleared small geographic tile and a fictional building. Explicit spatial CRS, vertical datum, units, local ENU transforms, resolution, capture date and accuracy. Unknown interiors are unknown. Maintain STAC catalog and versioned source manifests; no global bulk copy without resource/rights review.
- Sources: authorized Android IMU/GNSS/camera, calibrated external LiDAR/thermal/radar/environmental sensors, robot read-only streams, agency-approved incident logs, and public environmental/geographic feeds. OGC SensorThings or Connected Systems adapters. Device discovery requires permission; communications reachability is not authorization. Never imply ubiquitous sensor coverage or human identity from RF.
- Store: immutable scoped raw envelopes/objects, content hashes, separately authenticated durable receipt and source capture time. SQLite edge; PostGIS spatial metadata, GeoParquet analytical partitions, Zarr volumetric fields, MCAP media streams as candidate formats. Tile/LOD and snapshot projections are disposable derived caches, not truth. Lazy retrieval, spatial/time partitioning, content deduplication, bounded queues, encrypted scoped caches, configurable retention; preserve required evidence under legal hold. Costs and licenses require review.
- Fusion: frame/clock alignment with uncertainty, calibration registry, source dependency groups, robust residual gating, alternative hypotheses, GTSAM factor graphs and Open3D geometry comparison as candidates. Detect correlated errors; do not count a reprocessed source twice. Abstain for stale/unknown pose, inadequate geometry, missing data or unresolved conflicts. No unsupported position or causal conclusion.
- Replay: reuse #115 and #99. Distinct event time, trusted knowledge time, revision and clock uncertainty. A chief can select as-known-then (only authorized durable accepted records before cutoff), retrospective reconstruction (new evidence clearly dated), or counterfactual simulation (separate branch). Preserve contradictory evidence, late reports, source outages and supersession; no overwrite. Display original raw references, transform/calibration/model version, assumptions, uncertainty, chain of custody and limitations. Export scoped manifest with hashes, reproducible renderer/model config and reviewer record. Hash alone is not authenticity. Case access, audit log, privacy minimization, retention and role separation required.
- Simulation: reuse #121 and #125. Gazebo/ROS2 for robotics/sensor models; NIST FDS/CFAST for scenario-specific smoke/heat estimates; MCAP for synthetic recording. Same schema with mandatory SIMULATED class, independent simulation namespace and seed/scenario/engine version. Compare ensemble alternatives, domain randomization (latency/dropout, occlusion, drift, smoke, geometry error, correlated bias). Synthetic observations never become measured records or appear in historical incident views as fact. No use of synthetic sensor claims to validate hardware.
- Self-learning: maintain frozen baseline and versioned candidate models, rights-cleared training split, independent environment/device/session holdout, calibration/reliability metrics, false alarms, missed detections, abstention/coverage, tail errors and compute budget. Train only on authorized reviewed labels, never blindly on own predictions. No automated production promotion, no unreviewed learning from sensitive cases. Shadow evaluation, independent approval, rollback and reproducible reports.
- Independent verifier: separate from estimator, test data and model lineage, negative controls, adversarial malformed evidence, withheld observations, provenance checks and cross-sensor residuals. Report contradictions and limits instead of using an AI consensus as proof. All displays distinguish measured, derived, inferred, simulated, unknown and conflicted.

## Work orders and gates
1. WIS4D-01: inventory existing #115/#99/#121/#125 and map open source adapters to current contracts. Verify licenses and versions, no new competing ledger.
2. WIS4D-02: build one fictional 3D building with bounded public context; manifest source, coordinate frames and uncertainty. Export portable local tiles, phone budget test. No fabricated real interiors.
3. WIS4D-03: seeded synthetic corpus with independent simulator truth held apart from input streams; delayed receipts, gaps, duplicate/conflicting data, clock drift and corrupted metadata. Compare known-then vs retrospective vs counterfactual; assert no synthetic contamination.
4. WIS4D-04: implement proposed GTSAM/Open3D adapters against frozen baseline; measure errors, uncertainty coverage and performance on held-out permitted public datasets before physical tests.
5. WIS4D-05: integrate authorized actual handset and one calibrated sensor in safe controlled environment; require independently witnessed data, authenticated Core acceptance and replay parity.
6. WIS4D-06: chief tabletop review: what was observed, what command knew, disputed hypotheses, unseen areas, interventions, evidence export. Independent investigator review, no automatic attribution or blame.
7. WIS4D-07: formal security/privacy and human factors qualification, calibrated physical testing; no operational release on synthetic success.

Proposed internal contract targets (not achieved): zero accepted unauthorized/cross-case inputs in defined tests; zero synthetic-as-measured promotion; zero future-knowledge leakage in test fixtures; identical canonical replay digest for identical inputs/config; all conclusions traceable or explicitly unknown. Register physical accuracy/latency/failure-rate targets only after intended use and independent protocols are defined. Compare against named baseline systems using reproducible tasks and uncertainty; no world-best claims without independent comparative evidence.

## Primary references
- OGC 3D Tiles https://www.ogc.org/standards/3DTiles/
- OGC CityGML https://www.ogc.org/standards/citygml/
- OGC SensorThings https://www.ogc.org/standards/sensorthings/
- OGC STAC https://www.ogc.org/standards/stac/
- USGS 3DEP https://www.usgs.gov/3d-elevation-program/
- Overture attribution/license https://docs.overturemaps.org/attribution/
- GTSAM https://gtsam.org/docs/
- Open3D https://www.open3d.org/
- Gazebo https://gazebosim.org/
- ROS2 rosbag2 https://github.com/ros2/rosbag2
- NIST FDS/Smokeview https://pages.nist.gov/fds-smv/
- W3C PROV https://www.w3.org/TR/prov-overview/
- NIST digital investigation scientific review https://www.nist.gov/publications/digital-investigation-techniques-nist-scientific-foundation-review

No integration, dataset acquisition, simulator execution or independent qualification is represented by this document.

## Revision 2 — trust is not agreement (2026-12-08)
- Historical replay must resolve only authenticated Core records available at the requested knowledge cutoff; a current local conflict or later Core contradiction must not rewrite the earlier command view. The current reconstruction remains fail-closed on conflicts. The revised projection and synthetic contract tests do not prove the completeness of the supplied archive, authentication, or actual knowledge of any human responder. Keep historical and current quarantine separate.
- The 3D synthetic benchmark now includes common-mode bias affecting every simulated independent source group. Apparent agreement can be systematically wrong. Preserve this negative control as an explicit limitation, not a test to tune away. An external anchor, independent calibration, source lineage and reference diversity are necessary; if unavailable, do not qualify a position for operational use.
- Score error and coverage jointly; report conditional RMSE, paired baseline, p95 error, large-error frequency among estimates and across all frames, and unknown count. The 2 m diagnostic threshold is synthetic only. No safety threshold or uncertainty confidence is established. Add independent session/building/device splits and frozen reference baselines before model selection.
- Self-teaching remains offline, versioned, reviewer-gated: no automatic training on predictions, no model promotion on synthetic results, no historical record modification. Preserve candidate failures and prior reports rather than claiming continuous improvement from selected successes.
- Next: one rights-cleared geometry tile and one fictional local structure, exact coordinate transformations, independent ground-truth adapter, complete append-only scoped receipt and conflict history, and measured holdout benchmarks before full simulator or live integration.
