# WaveRadar — Lebanon, Missouri Digital Twin V1

Status: IMPLEMENTATION BRANCH / RESEARCH BASELINE  
Branch: feat/lebanon-digital-twin-v1  
Method: lebanon-twin-v1.0.0

## Purpose

Create the first persistent geographic deployment region for WaveRadar/WIS. The digital twin is the shared spatial reference for WIS, sensor observations, incident replay, prediction evaluation and later responder interfaces. It is not a visualization-only demo and is not an operational emergency-response product.

## V1 implementation in this branch

- Lebanon-centered map using OpenStreetMap tiles.
- 3D building-massing view generated from retrieved OSM building footprints; only explicitly tagged heights are extruded, and unknown-height structures remain ground-level outlines.
- Read-only viewport queries against Laclede County GIS address-point, road and fire-department reference layers.
- Address lookup against fields discovered from county address-point layer metadata.
- Zoom-gated OpenStreetMap building-footprint retrieval through Overpass.
- Provenance metadata attached to normalized features: source, URL, retrieval time, evidence class and method version.
- Explicit separation of public reference data from independently verified measurements.
- Device geolocation only after an explicit user action; reported GNSS accuracy is displayed as a phone observation.
- UI labels for missing building heights/interiors and unconnected live sensors, incident feeds and predictions.

The V1 view does not claim a complete city model, accurate building heights where source tags are absent, interior geometry, sensor coverage, occupancy, hazard state, emergency routing, or life-safety readiness.

## Geographic sources

1. Laclede County GIS / Integrity GIS — the public county GIS directory exposes the assessor map service and identifies address-point, road and fire-department layers. The application queries layer 1 (address points), layer 2 (roads) and layer 6 (fire-department reference points) in the visible map extent. Fire-department points are locations only; they do not indicate staffing, availability or dispatch status. County GIS data is treated as public reference data, not survey truth.
2. OpenStreetMap — building ways are retrieved only when the user zooms to building scale. OSM footprints are volunteer-mapped, incomplete and subject to ODbL attribution and terms. Building height is used only when explicitly present in source tags; otherwise height and floor count remain unknown.
3. OpenStreetMap raster tiles — map baselayer with visible attribution.

No parcel-owner data is requested or displayed. No private building interiors, resident/occupant data or protected emergency records are ingested.

## Data contract

Every feature carries _twin provenance:
- source ID, source name and source URL;
- evidence class;
- retrieval timestamp;
- method version;
- operationallyVerified=false;
- geometry completeness where relevant.

The adapter does not upgrade public reference data to MEASURED. A later measured observation must retain its own device, sensor, capture-time, coordinate-frame, calibration, uncertainty, integrity and review provenance.

## Known limitations / fail-closed behavior

- County GIS layer IDs and fields are provider-controlled; runtime metadata discovery is used, and service failures are shown as unavailable.
- Address field discovery is heuristic. If no suitable field exists, address search fails explicitly rather than guessing.
- County layer query results are capped per viewport; the interface is a spatial slice, not a complete offline city download.
- Overpass is a public shared service with rate limits; building requests are zoom-gated and throttled.
- OSM building coverage, shape and tags may be incomplete or stale.
- The 3D massing view is not a surveyed city model; untagged heights are deliberately not estimated and terrain elevation is not yet integrated.
- Public map data does not establish the location, condition or occupancy of people.
- No sensor or incident feeds are connected in V1.
- No production data is written and no historical evidence is modified.

## Development sequence

### P0 — geographic backbone
- Verify county GIS layer metadata, coordinate reference systems, field mapping and query limits.
- Add stable WaveRadar feature IDs and a source manifest with retrieval and version information.
- Add city-limit and public safety facility layers only after source, geometry, permission and update cadence are verified.
- Add local cache with bounded storage, source timestamps and explicit stale-state handling.

### P1 — building intelligence
- Build a building registry linking address points, OSM footprints and permitted authoritative building records.
- Preserve conflicts between sources; never silently snap one source to another.
- Populate floors, rooms, entrances, utilities and construction details only from authorized, source-backed records.
- Represent missing interiors as UNKNOWN.

### P2 — 3D / temporal world model
- Use OGC 3D Tiles for streamed 3D derivatives and CityGML / IFC where rights-cleared geometry exists.
- Keep source geometry and evidence records authoritative; rendering tiles are disposable derivatives.
- Add coordinate frames, vertical datum, transform lineage, geometry accuracy and capture date.
- Add event-time / knowledge-time replay using existing WaveRadar event and WorldModelSnapshot contracts; do not create a competing ledger.

### P3 — WIS and validation integration
- Connect authorized sensor observations through the existing event envelope and authenticated Core receipts.
- Separate raw observation, accepted evidence, derived geometry, inferred state, forecast and simulation.
- Add independent-reference evaluation before any positioning or hazard estimate is shown as operationally qualified.
- Add historical, retrospective and counterfactual replay as distinct modes.
- Prediction results must carry model version, input snapshot, forecast horizon, uncertainty, calibration state and independent backtest result.

### P4 — responder workflows
- Add incident-command overview, address/building drill-down, route context and scoped evidence export.
- Add offline region packages only after source licenses, size, retention, encryption and synchronization behavior are reviewed.
- Conduct human-factors and physical validation before any life-safety use.

## Acceptance gates

- [ ] County GIS metadata and layer field mappings independently inspected.
- [ ] Correct coordinate transformations confirmed against known control points.
- [ ] Address search repeatably resolves known public test addresses.
- [ ] Road/address geometry queries respect viewport and response limits.
- [ ] OSM footprints preserve attribution and do not invent heights.
- [ ] All features carry source and retrieval provenance.
- [ ] Unknown geometry remains unknown.
- [ ] Data-source outages and stale data are visible.
- [ ] Mobile performance and offline behavior tested on target Android device.
- [ ] WIS ingestion and replay use existing event/evidence contracts without a second ledger.
- [ ] Independent ground-truth protocol completed before operational accuracy claims.

Current state: implementation is in a draft PR. The initial CI run passed the existing data-contract and capability-graph checks, then failed on an open-ring polygon test fixture; the fixture was corrected. The current head still requires a fresh CI run, live GIS/CORS verification and target-phone testing. No merge or deployment has occurred.
