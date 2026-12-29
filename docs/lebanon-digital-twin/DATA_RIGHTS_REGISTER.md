# Lebanon Digital Twin — GIS Data Rights Register

**Status:** draft research register; owner/legal review required.  
**Last reviewed:** 2026-12-29  
**Purpose:** prevent any source with unresolved or conditional rights from entering persistent storage, offline packages, redistributed datasets, or commercial product bundles.

This register distinguishes (1) access to a service endpoint, (2) rights in the underlying dataset, and (3) permission to use the service/API at a particular rate and for a particular purpose. Public queryability is not a license. No legal conclusion is made here.

## Admission states

- `APPROVED`: written/authoritative terms reviewed for the intended use.
- `APPROVED_WITH_CONDITIONS`: use permitted only under recorded attribution, share-alike, notice, or other conditions.
- `PUBLIC_VIEW_ONLY`: view/query permitted, but persistence, offline caching, redistribution, or commercial reuse is not established.
- `LICENSE_REQUIRED`: obtain a license or written permission before the proposed use.
- `RESTRICTED`: access is gated or restricted; do not bypass controls.
- `UNKNOWN`: insufficient evidence to classify.

Until a layer has an approved state for the exact intended use, enforce `persistence_allowed=false`, `offline_cache_allowed=false`, and `redistribution_allowed=false`. A status for one use does not imply approval for another.

## Layer register

| Layer / dataset | Publisher and source | Rights evidence currently recorded | Current state | Persistence / offline / redistribution | Required next evidence |
|---|---|---|---|---|---|
| Municipal boundary | City of Lebanon ArcGIS, `COL_RoadsWardsBoundry/1` | Publicly queryable endpoint; no clear reuse license or accessInformation statement found in reviewed service metadata | `PUBLIC_VIEW_ONLY` (provisional) | Blocked | City-published layer terms or written confirmation covering copies, derivatives, offline use, attribution, and commercial product use |
| Road centerlines | City of Lebanon ArcGIS, `COL_RoadsWardsBoundry/0` | Same City service-rights gap; endpoint access is not reuse permission | `PUBLIC_VIEW_ONLY` (provisional) | Blocked | Layer-specific terms or written City confirmation |
| Situs address points | City of Lebanon ArcGIS, `EnergovWMP_Map/0` | Same City service-rights gap. Schema includes owner-mailing fields; adapter must exclude all `OWNADD*` fields and wildcard requests | `PUBLIC_VIEW_ONLY` (provisional) | Blocked; owner-mailing data prohibited from intake | Layer-specific terms; privacy review of requested situs fields; written confirmation for intended reuse |
| Zoning districts | City of Lebanon ArcGIS, `Zoning_District/0` | Same City service-rights gap | `PUBLIC_VIEW_ONLY` (provisional) | Blocked | Layer-specific terms or written City confirmation |
| City/county parcel, hydrant, utility, facility or response layers not yet admitted | Publisher/source not yet inventoried | No source-specific rights evidence recorded | `UNKNOWN` | Blocked; do not scrape gated services | Identify publisher, exact layer/service ID, terms, privacy classification, and permitted uses before access or intake |
| U.S. building footprints | Microsoft/Esri hosted feature service; Microsoft U.S. Building Footprints | Esri item metadata declares ODbL 1.0; feature service and dataset may have separate API/service conditions. Source data is mixed-vintage; Lebanon imagery vintage not established | `LICENSE_REQUIRED` for product persistence/distribution; research evaluation only pending documented compliance review | No persistent/offline/redistribution package until compliance design and review are approved | Record attribution and source version; determine whether resulting database is derivative/collective; review share-alike obligations, service limits, commercial distribution and update strategy |
| OpenStreetMap building/road/POI data | OpenStreetMap contributors; OSM/Overpass | ODbL applies to OSM database; public tile/API service policies are separate. OSM data is reference geometry, not authoritative completeness or safety data | `LICENSE_REQUIRED` for product persistence/distribution; bounded research evaluation only pending ODbL compliance review | No production tile scraping; no offline database packaging until ODbL and service policy are reviewed | ODbL attribution/share-alike and derivative-database analysis; choose compliant data distribution/hosting; record OSM base timestamp and extract scope |
| USGS 3DEP LiDAR point cloud | U.S. Geological Survey 3DEP | USGS products are generally public domain; exact product metadata, coverage, acquisition date, horizontal/vertical datum, and tile manifest must be verified | `APPROVED_WITH_CONDITIONS` for public-domain source use, subject to product/metadata verification | Candidate product only; do not infer point coverage inside Lebanon from project-level intersection | Verify exact tile IDs intersect municipal AOI, metadata, datum, nodata, quality, and product version before ingest |
| USGS 3DEP 1 m DEM | U.S. Geological Survey 3DEP | Public-domain source lead; four candidate GeoTIFF objects identified, but exact municipal polygon intersection and nodata coverage not verified | `APPROVED_WITH_CONDITIONS` for source evaluation; actual local coverage **UNKNOWN** | No production terrain claim or persisted operational layer until coverage/metadata verified | Download/inspect only after source and storage review; verify AOI intersection, nodata, vertical datum, resolution, acquisition date, checksums |
| Missouri statewide imagery | Missouri Spatial Data Information Service (MSDIS) / AWS registry reference | Statewide 2023/2024 six-inch imagery described as CC BY 4.0 in the reviewed registry reference; exact service/product version, attribution and service-use terms still need confirmation | `APPROVED_WITH_CONDITIONS` candidate | Not admitted to offline or commercial bundle yet | Confirm authoritative license statement for exact imagery product, attribution, version, update policy, and API/service terms |
| Overture Maps buildings | Overture Maps Foundation | Buildings theme includes OSM-derived data and is described as ODbL; coverage/source mix for Lebanon not yet inspected | `UNKNOWN` for Lebanon-specific admission | Blocked pending extract and rights review | Inspect Lebanon source mix, per-feature provenance, ODbL obligations, and service/download terms |

## Source-specific controls

1. Keep source retrieval transient until the exact layer's intended-use permissions are documented.
2. Never persist or package City of Lebanon layers while their reuse rights remain unresolved.
3. Keep address intake limited to situs/navigation fields; reject `OWNADD*` and wildcard field requests.
4. Treat ODbL datasets as a separate compliance workstream. Attribution alone does not resolve share-alike or derivative-database questions.
5. Treat API/service terms and dataset license as independent gates. Do not use public tile services as a substitute for a compliant data-distribution plan.
6. Do not bypass the Laclede County GIS login/access restriction or scrape gated services.
7. Preserve source URL, publisher, layer/service ID, retrieval timestamp, query parameters, source version/edit date, object IDs, attribution text, license URL, and a content digest for every transient intake manifest.
8. Never promote a geometry to authoritative building identity, height, occupancy, construction, or life-safety truth solely because a dataset is downloadable.

## Required evidence record per layer

Before any state is upgraded, record:

- Publisher, custodian, exact dataset/layer ID, source URL and service/API endpoint.
- License/terms URL and dated copy or written permission; exact version and scope.
- Attribution text and any notice, share-alike, redistribution, derivative-database, or commercial-use obligations.
- API/service rate limits, caching restrictions, authentication requirements, and permitted retrieval method.
- Privacy classification and field-level minimization review.
- Explicit permissions for transient query, persistence, offline caching, derivatives, redistribution, and commercial use.
- Reviewer, review date, decision rationale, expiry/recheck trigger, and link to supporting evidence.

## Decision gate

No unresolved or unknown layer may enter a persistent scene store, offline field package, release artifact, or customer-facing export. The application must fail closed if rights metadata is missing, contradictory, expired, or not approved for the requested use. A source's public availability, an internal test pass, or an attribution string is not sufficient evidence of permission.

## Owner-review actions (not performed)

- Request the City of Lebanon's applicable GIS data terms/license and machine-readable data-sharing options for emergency-response research and product development.
- Have qualified counsel or a data-rights reviewer assess ODbL derivative-database and commercial-distribution implications.
- Confirm the exact MSDIS imagery product license and the USGS tile-level coverage/metadata.
- Approve each layer independently for transient, persistent, offline, derivative, redistribution, and commercial use.

No external request, agreement, purchase, dataset download, persistent data write, or deployment is authorized by this document.
