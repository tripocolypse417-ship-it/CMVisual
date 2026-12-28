# Lebanon Digital Twin — Foundation

**Status:** foundation specification; no city dataset has been ingested or independently validated by this change.

## Mission

Lebanon, Missouri is WaveRadar's first permanent geographic deployment region. The twin is a durable, versioned representation of the real place, not a disposable visualization or a synthetic demo. It is the shared geographic and temporal backbone for WIS, incident context, spatial reconstruction, sensor fusion, prediction, verification, and replay.

## What exists versus what is missing

The current application has a spatial workspace, detection/track/prediction pathways, a world-model search component, and a scan-oriented local floorplan. The local floorplan is not city-scale geographic data. A world-model snapshot is not proof of a complete or geographically registered city model.

The first verified gap is the absence of an admitted Lebanon municipal boundary/building-footprint dataset and a persistent geographic layer pipeline.

## Source hierarchy

1. **City of Lebanon official maps and records.** The City's Maps page links official maps and a public ArcGIS web map with queryable municipal boundary, road, address-point, and zoning layers. The City layers are accessible for read-only queries, but their reuse license is not declared. The separate county GIS viewer/REST service presents a sign-in/access restriction; do not scrape it or bypass access.
2. **Missouri Spatial Data Information Service (MSDIS).** Missouri's primary spatial-data clearinghouse provides public vector data, imagery, LiDAR-derived elevation data, and REST services. The 2023/2024 statewide six-inch imagery is publicly served and documented as CC BY 4.0. LiDAR is organized by project/service; coverage and acquisition date must be checked at the Lebanon AOI before use.
3. **Open building-footprint aggregations.** Microsoft/Esri's U.S. building footprints and Overture's global buildings theme are available under ODbL. They provide broad fallback coverage but include mixed-vintage or ML-derived geometry. Preserve source identity, source date where available, and license obligations; validate locally against current imagery and authoritative records. Overture updates monthly and conflates multiple open sources, but its Lebanon source mix still needs inspection.
4. **OpenStreetMap (OSM).** Use as an additional bootstrap/reference source for roads, buildings, and points of interest only when a valid Lebanon municipal boundary polygon is resolved. OSM building completeness and positional quality vary. Preserve ODbL attribution and source/version metadata. OSM is not an authoritative cadastral or building-safety record.
5. **USGS 3DEP / elevation.** Use only after confirming the exact tile/service footprint, collection date, quality level, vertical datum, and terms for the Lebanon AOI.
6. **Operational/partner data.** Add only through documented authorization, data-use rights, privacy controls, and source-specific provenance.

## Initial source findings (2026-12-28)

- City of Lebanon official Maps page: https://www.lebanonmissouri.org/366/Maps
- Public City ArcGIS web map item: https://www.arcgis.com/home/item.html?id=1bd59c32195a44f98e2af40f09c2bf15
- City municipal boundary layer: https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/COL_RoadsWardsBoundry/FeatureServer/1
- City road centerlines: https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/COL_RoadsWardsBoundry/FeatureServer/0
- City address points: https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/EnergovWMP_Map/FeatureServer/0
- City zoning: https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/Zoning_District/FeatureServer/0
- Laclede County GIS viewer: https://lacledegis.integritygis.com/H5/Index.html?viewer=laclede (access appears restricted; no bypass)
- USGS 3DEP LiDAR Point Cloud index: https://index.nationalmap.gov/arcgis/rest/services/3DEPElevationIndex/MapServer/8
- USGS 3DEP 1-meter DEM index: https://index.nationalmap.gov/arcgis/rest/services/3DEPElevationIndex/MapServer/18
- USGS identified Lebanon project: MO_FEMA_R7_North_2017_D18 / MO_FEMAR7_North_A4_2017 (QL2; collected 2017-12-01 through 2018-04-24; 1 m DEM GSD)
- USGS 1 m DEM project product: https://prd-tnm.s3.amazonaws.com/index.html?prefix=StagedProducts/Elevation/1m/Projects/MO_FEMAR7_North_A4_2017
- USGS point cloud project folder: https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/MO_FEMA_R7_North_2017_D18/MO_FEMAR7_North_A4_2017
- MSDIS REST services documentation: https://msdis.missouri.edu/web-services/
- MSDIS main clearinghouse: https://msdis.missouri.edu/
- Missouri statewide imagery license reference: https://registry.opendata.aws/mo-gis-imagery/
- MoDOT 2021 Lebanon city map (transportation context, not a current parcel/building dataset): https://www.modot.org/sites/default/files/documents/CityMap_LEBANON.pdf

## Source verification update (2026-12-28)

### Official City of Lebanon layers located

The City's public ArcGIS web map (item `1bd59c32195a44f98e2af40f09c2bf15`) exposes these read-only query endpoints:

| Layer | Feature layer | Count observed |
|---|---|---:|
| Municipal boundary | [COL_RoadsWardsBoundry/1](https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/COL_RoadsWardsBoundry/FeatureServer/1) | 1 polygon |
| Road centerlines | [COL_RoadsWardsBoundry/0](https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/COL_RoadsWardsBoundry/FeatureServer/0) | 1,941 |
| Address points | [EnergovWMP_Map/0](https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/EnergovWMP_Map/FeatureServer/0) | 7,919 |
| Zoning districts | [Zoning_District/0](https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/Zoning_District/FeatureServer/0) | 216 |

The municipal boundary query returned exactly one polygon in EPSG:4326. The app's web map metadata and feature-layer metadata do not declare a clear reuse license or accessInformation/copyright statement. Therefore these endpoints are **publicly queryable, but reuse rights remain unresolved**. The adapter returns source metadata and explicitly sets `persistence_allowed: false`; do not create permanent copies, offline caches, or redistribute these records until the City confirms terms.

County GIS remains a separate access path. Its viewer/REST service requires login; do not bypass it. The City's public ArcGIS services above are distinct from that restricted county service.

**Address privacy:** the City's address-point schema also exposes owner mailing-address fields (`OWNADD1`, `OWNADD2`, `OWNADDCITY`, `OWNADDST`, `OWNADDZIP`). The adapter explicitly excludes all `OWNADD*` fields and blocks callers from requesting them. It fetches only situs address/location fields needed for navigation; no owner mailing addresses are required for the twin.

### Microsoft building footprints candidate

A second, stronger footprint source is available through Esri's public hosted feature service for Microsoft's U.S. building-footprint dataset:

- Feature service: https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/MSBFP2/FeatureServer/0
- Esri item: https://www.arcgis.com/home/item.html?id=bb69f10baf334d4c935a0fb23d758f38
- License: ODbL 1.0 (explicitly declared in the item metadata)
- Service geometry: polygon; spatial query and pagination supported; maximum 2,000 features per page.
- Query against the Lebanon city bounding box returned **7,452 intersecting footprint features**. This is a bounding-box count, not the final municipal-boundary count; the branch adapter applies centroid-in-official-boundary filtering.
- The Missouri source archive lists 3,190,076 footprints (840.28 MiB uncompressed). The hosted feature layer's data edit timestamp is 2022-04-13 and exposes only OBJECTID, BlockgroupID, StateAbbrev and geometry; no per-feature imagery date, height, floor count, occupancy, or use.
- Microsoft states that the national dataset has mixed imagery vintage; areas outside the highlighted 2019–2020 refresh region average approximately 2012. Whether Lebanon is within the refresh region is not established. The repository was archived on 2026-10-08.

This is the best current free footprint candidate for the city, but not an authoritative municipal inventory. Use as ODbL reference geometry, compare with OSM and current orthophotography, preserve source IDs, and do not infer building height or occupancy. ODbL obligations require a deliberate license decision before persisting or distributing a derived database. The adapter therefore sets `persistence_allowed: false` pending review.

### Overture Maps cross-check candidate

Overture Maps publishes monthly, cloud-native GeoParquet building and building-part data with global coverage. Its buildings theme combines OSM with compatible community/authoritative sources and ML-derived footprints; the buildings theme is ODbL because it includes OSM-derived data. It is a useful independent cross-check and may provide source-level attribution or 3D attributes for some buildings, but coverage and attribute provenance must be inspected for Lebanon before admission. No Overture data has been queried or downloaded in this work.

References:
- Microsoft U.S. building footprints README: https://github.com/microsoft/USBuildingFootprints
- Microsoft/Esri hosted feature layer: https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/MSBFP2/FeatureServer/0
- Overture buildings guide: https://docs.overturemaps.org/guides/buildings/
- Overture attribution/licensing: https://docs.overturemaps.org/attribution/

### OpenStreetMap fallback

Nominatim resolves the Lebanon, Missouri administrative boundary to OSM relation `140312`. An Overpass area query against that relation returned **6,939 building ways** at OSM base timestamp `2026-12-28T19:53:20Z`. This is a count of mapped OSM building ways, not a verified physical building count, not a completeness estimate, and not a substitute for the City's official boundary or building records. OSM building ways are used only as unverified reference geometry; ODbL attribution and terms apply.

### USGS 3DEP LiDAR and elevation located

The USGS National Map 3DEP Lidar Point Cloud index returned an intersecting project footprint for Lebanon:

- Project: `MO_FEMA_R7_North_2017_D18`
- Work unit: `MO_FEMAR7_North_A4_2017`
- Quality level: **QL2** (nominal pulse spacing approximately 0.7 m)
- Collection window: 2017-12-01 through 2018-04-24
- Associated DEM ground-sample distance: **1 m**
- Point-cloud publication date: 2019-06-09
- 1-meter DEM index publication date: 2019-06-13
- Point-cloud product: https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/MO_FEMA_R7_North_2017_D18/MO_FEMAR7_North_A4_2017
- 1-meter DEM product: https://prd-tnm.s3.amazonaws.com/index.html?prefix=StagedProducts/Elevation/1m/Projects/MO_FEMAR7_North_A4_2017
- Metadata: https://prd-tnm.s3.amazonaws.com/index.html?prefix=StagedProducts/Elevation/metadata/MO_FEMA_R7_North_2017_D18/MO_FEMAR7_North_A4_2017

This is a major terrain-data lead, but the point-cloud result needs a stricter qualification. The project-level index query confirms an intersecting footprint, but the public LAS/LAZ download manifest lists 4,428 tile IDs and none fall within the computed Lebanon municipal 100 m MGRS range (15SWB265643 to 15SWB332745). Therefore actual point-cloud coverage inside Lebanon is not established and appears absent from this project; do not claim building-height/roof-surface coverage from the project footprint. The associated 1-meter DEM product has four candidate GeoTIFF objects in the expected UTM tile range, but exact polygon intersection and nodata coverage remain unverified. The project is historical (2017–2018); freshness, vertical datum, and accuracy must be checked. USGS 3DEP products are public domain/free of use restrictions per USGS product guidance.

### MSDIS LiDAR check

The queried MSDIS ImageServer catalog candidates returned zero raster catalog records intersecting the Lebanon AOI where spatial query was supported. Two other candidate services did not support that query operation. Do not infer coverage from broad service bounding boxes. USGS 3DEP is the confirmed source lead for the initial elevation layer; continue checking for newer local acquisitions through the USGS index and the City's/county's authorized records.

## Canonical data model

All layers must be versioned, source-attributed, and independently refreshable.

| Layer | Required content | Initial authority | Evidence / quality state |
|---|---|---|---|
| Administrative AOI | Municipal boundary, county boundary, service area | City/county/state | Source-checked; geometry QA pending |
| Address & street network | Address points, road centerlines, names, routing attributes | City/county/911/MSDIS; OSM fallback | Source-specific; completeness pending |
| Building footprints | 2D outlines, stable source IDs, attributes, source date | City/county/MSDIS; Microsoft/Esri, Overture, OSM fallbacks | Reference geometry; unverified |
| Building model | Height, floors, roof, entrance, vertical circulation, interior topology | Authoritative plans/records and controlled scans | Unknown until sourced |
| Terrain & elevation | DEM/DTM/DSM, contours, vertical datum, quality | MSDIS/USGS 3DEP | Coverage pending |
| Imagery | Orthophoto tiles, capture date, resolution, license | MSDIS | Public service identified; AOI check pending |
| Infrastructure | Hydrants, water, gas, electric, telecom, access controls | Authorized utility/municipal exports | Not available until authorized |
| Risk & hazards | Flood, wildfire, weather exposure, road closure, hazmat context | Official agency feeds | Source-specific |
| Incident history | Calls, event timelines, outcomes, command decisions | Authorized records only | Not ingested |
| Live observations | Phone, camera, thermal, UWB, RF, drone/vehicle sensors | Authorized device adapters | Separate from reference geography |
| Prediction & replay | Versioned forecasts, outcomes, as-known-at-time snapshots | WaveRadar derived from admissible inputs | Not validated for operational use |

## Spatial and temporal rules

- Use EPSG:4326 for interchange and web display; transform to a documented metric CRS (initially NAD83 / UTM zone 15N, EPSG:26915) for metric distances and area calculations. Confirm source datum before transformation.
- Every feature carries stable source ID, source organization, canonical URL, dataset/version, source timestamp, retrieval timestamp, license/rights, coordinate reference system, transformation history, and geometry QA status.
- Preserve source geometry unchanged. Store normalized/derived geometry as a separate version linked to the original.
- Never infer a building's height, floors, occupancy, room layout, or structural properties from a 2D footprint alone.
- Unknown is a first-class state. No synthetic geometry or model inference may silently fill a missing building or attribute.
- Historical replay must use ingestion/receipt time as well as source time. Data without a trustworthy receipt timestamp cannot support strict “what was known then” reconstruction.
- Corrections are append-only and versioned. Do not rewrite legacy observations or promote source data to validated merely because it loaded successfully.

## Acquisition and admission gates

1. Resolve the official municipal boundary and document source, CRS, version, and rights.
2. Obtain building footprints and address/road layers from the highest-authority accessible source; use OSM only as a clearly labeled fallback.
3. Check geometry validity, duplicates, coordinate range, topology, positional consistency against current imagery, and coverage gaps.
4. Confirm the LiDAR/DEM footprint and quality metadata for the actual city AOI.
5. Register immutable source manifests and checksums for downloaded files.
6. Admit each layer only after rights, provenance, schema, CRS, coverage, and quality checks pass.
7. Integrate the admitted layers into a geographic WIS view; keep existing local scan/floorplan mode separate.
8. Add building-level 3D attributes only when supported by authoritative source data or calibrated capture.

## Acceptance gates

- **G0 — AOI:** authoritative Lebanon municipal boundary resolved; CRS and boundary version recorded.
- **G1 — Basemap:** roads, addresses, imagery, and building footprints loaded with attribution, source date, coverage counts, and QA results.
- **G2 — Building registry:** each building has a stable source identity, geometry version, provenance, and explicit unknown fields.
- **G3 — 3D:** elevations/heights and vertical geometry have a source and uncertainty; no extrusion-as-fact.
- **G4 — WIS integration:** address search, map selection, building context, layers, and offline cache all use the same canonical feature IDs.
- **G5 — Temporal twin:** append-only change history and deterministic as-known-at-time replay.
- **G6 — Sensors:** observations attach to explicit coordinate frames and uncertainty; no unregistered point placement.
- **G7 — Prediction/verification:** forecast horizon, probability, calibration, uncertainty, source versions, and outcome evaluation are recorded.
- **G8 — Field readiness:** independent geographic and physical validation, security/privacy review, offline/recovery tests, and human-factors review.

No gate is passed by this specification alone. No merge, deployment, partner contact, data purchase, or restricted-data access is authorized by this change.

## Preview workspace

The branch adds a separate authenticated `/lebanon-twin` page linked from the WaveRadar home HUD. It is intentionally separate from the local scan/floorplan workspace. Users can load City boundary/roads/safe address points/zoning, search the loaded address points, select building reference footprints, load OSM reference footprints, and inspect USGS coverage-index layers on demand. The page performs transient browser reads only; it does not write to the database, cache, or persist source records. It labels the evidence/rights state and exposes the remaining WIS integration gates. This is a geographic reference-layer preview, not the completed temporal/sensor/incident/prediction twin.

## Immediate blockers

- The City boundary, roads, address points, and zoning layers are publicly queryable, but their reuse license/terms are not yet established. The public City map has no building-footprint layer. Microsoft/Esri ODbL footprints are the current free fallback candidate (7,452 features intersect the municipal bounding box), but local geometry and imagery vintage need QA and ODbL obligations need review.
- County GIS viewer access appears restricted; obtain a lawful public export or written permission rather than automating around the login.
- A USGS 3DEP QL2 project footprint and associated 1-meter DEM product intersect the Lebanon AOI at index level. Four 10-km 1-meter DEM tile candidates (x52y416, x52y417, x53y416, x53y417) were identified; exact polygon intersection and nodata coverage remain pending. The 4,428-file LAZ manifest has no tile IDs in Lebanon's computed 100 m MGRS range, so actual point-cloud coverage is not established. Queried MSDIS catalog candidates did not confirm coverage.
- Current WIS map is a local scan workspace, not yet a geographic city twin.
- Address-to-building joins, building vertical attributes, and operational infrastructure layers remain unavailable.

## Primary references

- City of Lebanon Maps: https://www.lebanonmissouri.org/366/Maps
- MSDIS: https://msdis.missouri.edu/
- MSDIS REST Services: https://msdis.missouri.edu/web-services/
- Missouri DNR imagery/LiDAR: https://dnr.mo.gov/land-geology/what-were-doing/imagery-light-detection-ranging-lidar
- MoDOT Lebanon City Map: https://www.modot.org/sites/default/files/documents/CityMap_LEBANON.pdf


## Additional source qualification — 2026-12-28

### Missouri statewide 2023/2024 six-inch imagery

MSDIS exposes both cached and dynamic ArcGIS ImageServer services for `Missouri_6inch_Statewide_2023_2024`:

- Dynamic service: https://stateimagery.msdis.missouri.edu/arcgis/rest/services/Missouri_6inch_Statewide_2023_2024_Dynamic/ImageServer
- Cached service: https://stateimagery.msdis.missouri.edu/arcgis/rest/services/Missouri_6inch_Statewide_2023_2024_Cached/ImageServer
- The service metadata reports 0.15 m pixel size and EPSG:26915; the cached service exposes 19 levels of detail.
- MSDIS identifies the collection as statewide 2023/2024 six-inch imagery. The Missouri imagery collection registry declares CC BY 4.0. Cite MSDIS and retain attribution on every view/export.
- The service's statewide extent intersects the broad Missouri region, but the exact Lebanon mosaic footprint, local acquisition date, cloud/shadow quality, and per-pixel completeness must be checked through image-service metadata/identify before using it to QA individual buildings.
- This is a high-value current orthophoto candidate for visual comparison of Microsoft/Esri and OSM footprints. It is imagery, not a building-footprint dataset, elevation model, or proof of occupancy/interior geometry.

Sources:
- MSDIS service directory: https://stateimagery.msdis.missouri.edu/arcgis/rest/services
- MSDIS REST service documentation: https://msdis.missouri.edu/web-services/
- Missouri statewide imagery license registry: https://registry.opendata.aws/mo-gis-imagery/
- Missouri DNR imagery overview: https://dnr.mo.gov/land-geology/what-were-doing/imagery-light-detection-ranging-lidar

### Missouri GIS disclosure / licensing context

Missouri Revised Statutes §82.1035 states that GIS information generally is not to be withheld unless properly closed, but does not require disclosure in computer-readable/manipulable form absent a license agreement; it also recognizes municipal authority to license GIS use. This is not a legal determination about the specific City ArcGIS endpoints or any particular dataset. It reinforces the existing conservative control: public query access is not treated as a blanket commercial-reuse grant. Obtain written City terms or a suitable license before persistent ingestion, redistribution, or commercial derivative use.

Source: https://revisor.mo.gov/main/OneSection.aspx?section=82.1035

### Next implementation opportunity

Add the CC BY 4.0 MSDIS orthophoto as an optional, attributed visual QA layer in the Lebanon workspace, with explicit acquisition-date/coverage metadata and no local raster caching. Keep the OSM basemap as a fallback. Use the orthophoto to identify footprint mismatches for human review only; do not automatically rewrite source geometry or promote building records to verified status.
