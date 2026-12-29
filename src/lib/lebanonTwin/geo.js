/**
 * Lebanon, Missouri digital-twin geospatial intake primitives.
 *
 * Official City of Lebanon ArcGIS layers are the preferred municipal source.
 * OSM building footprints are a fallback reference dataset and remain
 * explicitly UNVERIFIED until source completeness and positional quality
 * have been assessed.
 */
export const OVERPASS_ENDPOINT = 'https://overpass.kumi.systems/api/interpreter';
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
export const LEBANON_CITY_LAYERS = Object.freeze({
  boundary: {
    title: 'City of Lebanon municipal boundary',
    url: 'https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/COL_RoadsWardsBoundry/FeatureServer/1',
    sourceId: 'city:COL_RoadsWardsBoundry/1',
    outFields: 'FID,STATEFP,PLACEFP,NAME,NAMELSAD,CLASSFP,ACRES,SQMI,GlobalID,EditDate',
  },
  roads: {
    title: 'City of Lebanon road centerlines',
    url: 'https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/COL_RoadsWardsBoundry/FeatureServer/0',
    sourceId: 'city:COL_RoadsWardsBoundry/0',
    outFields: 'FID,StreetName,StreetType,SufDir,StreetAll,Display_fo,Classified,ONEWAY,SPEED,TLID,GlobalID,EditDate',
  },
  addresses: {
    title: 'City of Lebanon address points',
    url: 'https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/EnergovWMP_Map/FeatureServer/0',
    sourceId: 'city:EnergovWMP_Map/0',
    outFields: 'FID,OBJECTID,PRIM_NUM,SUF_NUM,PRE_DIR,STR_NAM,STR_TYPE,SUF_DIR,UNIT_NAM,UNIT_TYPE,UNIT_NUM,CITY,ST,ZIP5,Address,TsAddress,Comm_Muni,Full_Road_,Type,HouseNumbe,GlobalID',
  },
  zoning: {
    title: 'City of Lebanon zoning districts',
    url: 'https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/Zoning_District/FeatureServer/0',
    sourceId: 'city:Zoning_District/0',
    outFields: 'FID,Name,ZONE_CODE,GlobalID,EditDate',
  },
});

const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const validPosition = (position) =>
  Array.isArray(position) && position.length >= 2 &&
  finite(position[0]) && finite(position[1]) &&
  position[0] >= -180 && position[0] <= 180 &&
  position[1] >= -90 && position[1] <= 90;

export function isPolygonGeometry(geometry) {
  if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) return false;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  if (!Array.isArray(polygons) || polygons.length === 0) return false;
  return polygons.every((rings) =>
    Array.isArray(rings) && rings.length > 0 &&
    rings.every((ring) =>
      Array.isArray(ring) && ring.length >= 4 &&
      ring.every(validPosition) &&
      ring[0][0] === ring[ring.length - 1][0] &&
      ring[0][1] === ring[ring.length - 1][1]
    )
  );
}

export function boundsOfGeometry(geometry) {
  if (!isPolygonGeometry(geometry)) throw new TypeError('A valid Polygon or MultiPolygon is required.');
  const positions = [];
  const visit = (coordinates) => {
    if (Array.isArray(coordinates) && coordinates.length && typeof coordinates[0] === 'number') {
      positions.push(coordinates);
      return;
    }
    for (const child of coordinates) visit(child);
  };
  visit(geometry.coordinates);
  const xs = positions.map((p) => p[0]);
  const ys = positions.map((p) => p[1]);
  return { west: Math.min(...xs), south: Math.min(...ys), east: Math.max(...xs), north: Math.max(...ys) };
}

function pointInRing(point, ring) {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects = ((yi > y) !== (yj > y)) &&
      (x < ((xj - xi) * (y - yi)) / ((yj - yi) || Number.EPSILON) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

export function pointInPolygonGeometry(point, geometry) {
  if (!validPosition(point) || !isPolygonGeometry(geometry)) return false;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some((rings) => {
    if (!pointInRing(point, rings[0])) return false;
    return !rings.slice(1).some((hole) => pointInRing(point, hole));
  });
}

function pointOnSegment(point, start, end) {
  const cross = (point[1] - start[1]) * (end[0] - start[0])
    - (point[0] - start[0]) * (end[1] - start[1]);
  const scale = Math.max(1, Math.abs(end[0] - start[0]), Math.abs(end[1] - start[1]));
  if (Math.abs(cross) > 1e-12 * scale) return false;
  return point[0] >= Math.min(start[0], end[0]) - 1e-12
    && point[0] <= Math.max(start[0], end[0]) + 1e-12
    && point[1] >= Math.min(start[1], end[1]) - 1e-12
    && point[1] <= Math.max(start[1], end[1]) + 1e-12;
}

function segmentsIntersect(a, b, c, d) {
  const orientation = (p, q, r) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  const epsilon = 1e-12;
  if (((o1 > epsilon && o2 < -epsilon) || (o1 < -epsilon && o2 > epsilon))
    && ((o3 > epsilon && o4 < -epsilon) || (o3 < -epsilon && o4 > epsilon))) return true;
  return (Math.abs(o1) <= epsilon && pointOnSegment(c, a, b))
    || (Math.abs(o2) <= epsilon && pointOnSegment(d, a, b))
    || (Math.abs(o3) <= epsilon && pointOnSegment(a, c, d))
    || (Math.abs(o4) <= epsilon && pointOnSegment(b, c, d));
}

function pointInPolygonOrBoundary(point, geometry) {
  if (pointInPolygonGeometry(point, geometry)) return true;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some((rings) => rings.some((ring) =>
    ring.slice(0, -1).some((vertex, index) =>
      pointOnSegment(point, vertex, ring[index + 1])
    )
  ));
}

/**
 * True when two valid GeoJSON polygonal areas share any point of area or
 * boundary. This avoids centroid-only clipping, which drops concave or
 * partially intersecting building footprints whose centroid lies outside
 * the municipal boundary.
 */
export function polygonIntersectsPolygonGeometry(first, second) {
  if (!isPolygonGeometry(first) || !isPolygonGeometry(second)) return false;
  const firstPolygons = first.type === 'Polygon' ? [first.coordinates] : first.coordinates;
  const secondPolygons = second.type === 'Polygon' ? [second.coordinates] : second.coordinates;

  for (const firstRings of firstPolygons) {
    const firstOuter = firstRings[0];
    for (const secondRings of secondPolygons) {
      const secondOuter = secondRings[0];
      if (firstOuter.some((point) => pointInPolygonOrBoundary(point, second))
        || secondOuter.some((point) => pointInPolygonOrBoundary(point, first))) return true;
      // Every ring is part of the polygon boundary: inner rings delimit
      // holes and must participate in edge-crossing checks as well.
      for (const firstRing of firstRings) {
        for (const secondRing of secondRings) {
          for (let i = 0; i < firstRing.length - 1; i += 1) {
            for (let j = 0; j < secondRing.length - 1; j += 1) {
              if (segmentsIntersect(firstRing[i], firstRing[i + 1], secondRing[j], secondRing[j + 1])) return true;
            }
          }
        }
      }
    }
  }
  return false;
}

export function centroidOfRing(ring) {
  if (!Array.isArray(ring) || ring.length < 4) throw new TypeError('A closed polygon ring is required.');
  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    const cross = x1 * y2 - x2 * y1;
    twiceArea += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (Math.abs(twiceArea) < 1e-12) {
    const points = ring.slice(0, -1);
    return [points.reduce((sum, p) => sum + p[0], 0) / points.length,
      points.reduce((sum, p) => sum + p[1], 0) / points.length];
  }
  return [cx / (3 * twiceArea), cy / (3 * twiceArea)];
}

export function buildOverpassBuildingQuery(bounds) {
  const values = [bounds?.south, bounds?.west, bounds?.north, bounds?.east].map(Number);
  if (!values.every(Number.isFinite) || values[0] >= values[2] || values[1] >= values[3]) {
    throw new TypeError('Valid south, west, north, east bounds are required.');
  }
  const [south, west, north, east] = values.map((v) => v.toFixed(6));
  return `[out:json][timeout:60];way["building"](${south},${west},${north},${east});out meta geom;`;
}

async function readJson(response, sourceName) {
  if (!response?.ok) throw new Error(`${sourceName} request failed: HTTP ${response?.status ?? 'unknown'}`);
  const payload = await response.json();
  if (payload?.error) throw new Error(`${sourceName} returned an error: ${payload.error.message || JSON.stringify(payload.error)}`);
  return payload;
}

/**
 * Fetch a public City of Lebanon ArcGIS FeatureServer layer as GeoJSON.
 * Data is returned transiently with unresolved reuse rights; this function
 * does not persist, cache, or redistribute the result.
 */
export async function fetchLebanonCityLayer(layerKey, {
  fetchImpl = globalThis.fetch,
  now = () => new Date().toISOString(),
  pageSize = 500,
  maxFeatures = 100000,
  outFields = null,
  where = '1=1',
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  const layer = LEBANON_CITY_LAYERS[layerKey];
  if (!layer) throw new TypeError('Unknown Lebanon city layer: ' + layerKey);
  const requestedFields = outFields || layer.outFields;
  if (layerKey === 'addresses' && (requestedFields.split(',').some((field) => /^\s*OWNADD/i.test(field)) || requestedFields.split(',').some((field) => field.trim() === '*'))) {
    throw new Error('Owner mailing-address fields are excluded from the WaveRadar city address adapter.');
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 2000) throw new TypeError('pageSize must be an integer from 1 to 2000.');
  if (!Number.isInteger(maxFeatures) || maxFeatures < 1 || maxFeatures > 100000) throw new TypeError('maxFeatures must be an integer from 1 to 100000.');
  // Freeze the service result set before geometry retrieval; offset paging can skip or repeat rows when ordering changes.
  const idUrl = new URL(layer.url + '/query');
  idUrl.search = new URLSearchParams({ where, returnIdsOnly: 'true', f: 'json' }).toString();
  const idPayload = await readJson(await fetchImpl(idUrl.toString(), { headers: { Accept: 'application/json' } }), layer.title + ' object-ID query');
  const objectIdField = idPayload && idPayload.objectIdFieldName;
  if (typeof objectIdField !== 'string' || !objectIdField.trim() || !Array.isArray(idPayload.objectIds)) throw new Error(layer.title + ' did not return a valid objectIdFieldName and objectIds array.');
  const ids = idPayload.objectIds;
  // Reject oversized manifests before any geometry batch is requested or accumulated.
  if (ids.length > maxFeatures) {
    throw new Error(layer.title + ' object-ID manifest exceeds maxFeatures (' + ids.length + ' > ' + maxFeatures + '); refusing an unbounded import.');
  }
  const keys = ids.map(String);
  if (keys.some((id) => !id || id === 'null' || id === 'undefined') || new Set(keys).size !== keys.length) throw new Error(layer.title + ' returned missing or duplicate object IDs; refusing an ambiguous import.');
  const stableIds = ids.slice().sort((x, y) => { const nx = Number(x), ny = Number(y); return Number.isFinite(nx) && Number.isFinite(ny) ? nx - ny : String(x).localeCompare(String(y)); });
  const fields = Array.from(new Set(requestedFields.split(',').map((x) => x.trim()).filter(Boolean).concat([objectIdField]))).join(',');
  const expected = new Set(stableIds.map(String));
  const received = new Set();
  const features = [];
  let pages = 0;
  for (let offset = 0; offset < stableIds.length; offset += pageSize) {
    const batch = stableIds.slice(offset, offset + pageSize);
    const url = new URL(layer.url + '/query');
    url.search = new URLSearchParams({ objectIds: batch.join(','), outFields: fields, returnGeometry: 'true', outSR: '4326', f: 'geojson' }).toString();
    const payload = await readJson(await fetchImpl(url.toString(), { headers: { Accept: 'application/geo+json, application/json' } }), layer.title);
    if (payload?.type !== 'FeatureCollection' || !Array.isArray(payload.features)) throw new Error(layer.title + ' did not return a GeoJSON FeatureCollection.');
    for (const feature of payload.features) {
      const properties = feature?.properties || {};
      const rawId = feature?.id ?? properties[objectIdField];
      if (rawId === null || rawId === undefined) throw new Error(layer.title + ' returned a feature without its ' + objectIdField + ' identity.');
      const key = String(rawId);
      if (!expected.has(key)) throw new Error(layer.title + ' returned unexpected object ID ' + key + '; refusing an inconsistent import.');
      if (received.has(key)) throw new Error(layer.title + ' returned duplicate object ID ' + key + '; refusing an inconsistent import.');
      received.add(key);
      features.push(feature);
    }
    pages += 1;
  }
  const missing = Array.from(expected).filter((id) => !received.has(id));
  if (missing.length) throw new Error(layer.title + ' object-ID reconciliation failed: ' + missing.length + ' of ' + expected.size + ' requested features were not returned.');
  return {
    type: 'FeatureCollection', features,
    metadata: {
      region: 'Lebanon, Missouri, USA', layer: layerKey, title: layer.title, source: 'City of Lebanon, Missouri',
      source_id: layer.sourceId, source_url: layer.url, retrieved_at: now(), feature_count: features.length,
      page_count: pages, selected_object_id_count: stableIds.length, max_feature_limit: maxFeatures, object_id_field: objectIdField,
      retrieval_method: 'OBJECT_ID_MANIFEST_BATCHES', coordinate_reference: 'EPSG:4326', rights_state: 'UNRESOLVED',
      validation_state: 'SOURCE_ACCESSED_NOT_INDEPENDENTLY_VALIDATED', persistence_allowed: false,
      privacy_state: layerKey === 'addresses' ? 'OWNER_MAILING_ADDRESS_FIELDS_EXCLUDED' : 'NO_PERSONAL_OWNER_MAILING_FIELDS_REQUESTED',
      warning: 'Public query access was verified, but an explicit reuse license was not found. Do not persist, redistribute, or use offline until data terms are confirmed.'
    }
  };
}
export async function fetchLebanonOfficialBoundary(options = {}) {
  const result = await fetchLebanonCityLayer('boundary', options);
  if (result.features.length !== 1 || !isPolygonGeometry(result.features[0]?.geometry)) {
    throw new Error('The City of Lebanon boundary layer did not return exactly one valid municipal polygon.');
  }
  const feature = result.features[0];
  return {
    ...result,
    features: [{
      ...feature,
      id: 'city:COL_RoadsWardsBoundry/1:1',
      properties: {
        ...(feature.properties || {}),
        source_id: 'city:COL_RoadsWardsBoundry/1:1',
        source: 'City of Lebanon, Missouri',
        evidence_class: 'REFERENCE_DATA',
        validation_state: 'SOURCE_ACCESSED_NOT_INDEPENDENTLY_VALIDATED',
      },
    }],
  };
}



const MICROSOFT_US_BUILDINGS_LAYER = 'https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/MSBFP2/FeatureServer/0';

/**
 * Query Microsoft's ODbL US building-footprint layer through Esri for the
 * Lebanon AOI. The service is spatially queried by city bounds, then filtered
 * by polygon intersection against the official City boundary. The source service
 * exposes no per-feature capture date or building-height fields.
 */
export async function fetchLebanonMicrosoftBuildingFootprints({
  fetchImpl = globalThis.fetch,
  now = () => new Date().toISOString(),
  boundaryFeatureCollection = null,
  batchSize = 1000,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 1000) {
    throw new TypeError('batchSize must be an integer from 1 to 1000.');
  }
  const boundary = boundaryFeatureCollection || await fetchLebanonOfficialBoundary({ fetchImpl, now });
  const boundaryGeometry = boundary?.features?.[0]?.geometry;
  if (!isPolygonGeometry(boundaryGeometry)) {
    throw new Error('A valid official Lebanon municipal boundary is required for building-footprint filtering.');
  }

  const bounds = boundsOfGeometry(boundaryGeometry);
  const idUrl = new URL(`${MICROSOFT_US_BUILDINGS_LAYER}/query`);
  idUrl.search = new URLSearchParams({
    where: '1=1',
    geometry: [bounds.west, bounds.south, bounds.east, bounds.north].join(','),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    returnIdsOnly: 'true',
    f: 'pjson',
  }).toString();
  const idPayload = await readJson(
    await fetchImpl(idUrl.toString(), { headers: { Accept: 'application/json' } }),
    'Microsoft building footprint ID query'
  );
  if (!Array.isArray(idPayload.objectIds)) {
    throw new Error('Microsoft building service did not return an objectIds array.');
  }

  const selectedIds = idPayload.objectIds;
  const features = [];
  let pages = 0;
  for (let offset = 0; offset < selectedIds.length; offset += batchSize) {
    const batch = selectedIds.slice(offset, offset + batchSize);
    const body = new URLSearchParams({
      objectIds: batch.join(','),
      outFields: 'OBJECTID,BlockgroupID,StateAbbrev',
      returnGeometry: 'true',
      outSR: '4326',
      f: 'geojson',
    }).toString();
    const payload = await readJson(
      await fetchImpl(`${MICROSOFT_US_BUILDINGS_LAYER}/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          Accept: 'application/geo+json, application/json',
        },
        body,
      }),
      'Microsoft building footprint geometry batch'
    );
    if (payload?.type !== 'FeatureCollection' || !Array.isArray(payload.features)) {
      throw new Error('Microsoft building service did not return a GeoJSON FeatureCollection.');
    }
    for (const feature of payload.features) {
      if (!isPolygonGeometry(feature.geometry)
        || !polygonIntersectsPolygonGeometry(feature.geometry, boundaryGeometry)) continue;
      const attributes = feature.properties || feature.attributes || {};
      const sourceId = attributes.OBJECTID ?? feature.id;
      features.push({
        ...feature,
        id: `microsoft:USBuildingFootprints:${sourceId}`,
        properties: {
          ...attributes,
          source_id: `microsoft:USBuildingFootprints:${sourceId}`,
          source: 'Microsoft US Building Footprints (hosted by Esri)',
          source_service: MICROSOFT_US_BUILDINGS_LAYER,
          boundary_source_id: 'city:COL_RoadsWardsBoundry/1:1',
          source_data_last_edit: '2022-04-13',
          source_image_vintage: 'UNKNOWN_FOR_THIS_FEATURE; DATASET VINTAGE IS MIXED',
          license: 'ODbL-1.0',
          attribution: 'Microsoft; hosted by Esri',
          evidence_class: 'REFERENCE_DATA',
          validation_state: 'UNVERIFIED',
          height: null,
          floor_count: null,
          occupancy: null,
          spatial_filter: 'POLYGON_INTERSECTION_WITH_OFFICIAL_CITY_BOUNDARY',
        },
      });
    }
    pages += 1;
  }

  return {
    type: 'FeatureCollection',
    features,
    metadata: {
      region: 'Lebanon, Missouri, USA',
      source: 'Microsoft US Building Footprints, hosted by Esri',
      source_url: MICROSOFT_US_BUILDINGS_LAYER,
      retrieved_at: now(),
      source_data_last_edit: '2022-04-13',
      source_image_vintage: 'MIXED; THIS FEATURE SERVICE DOES NOT EXPOSE PER-FOOTPRINT CAPTURE DATES',
      license: 'ODbL-1.0',
      attribution: 'Microsoft; hosted by Esri',
      rights_state: 'ODBL_REVIEW_REQUIRED',
      persistence_allowed: false,
      query_bounds: bounds,
      selected_object_id_count: selectedIds.length,
      page_count: pages,
      feature_count: features.length,
      validation_state: 'UNVERIFIED',
      warning: 'Computer-generated footprints from mixed-vintage imagery. The hosted feature layer exposes no per-feature imagery date, height, floors, occupancy, or use. Validate geometry against current orthophotography and independent sources before operational use.',
    },
  };
}

const USGS_3DEP_INDEX = 'https://index.nationalmap.gov/arcgis/rest/services/3DEPElevationIndex/MapServer';

async function fetchUsgsIndexLayer(layerId, boundaryGeometry, {
  fetchImpl = globalThis.fetch,
  now = () => new Date().toISOString(),
  outFields = '*',
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  if (!isPolygonGeometry(boundaryGeometry)) throw new TypeError('A valid Lebanon municipal polygon is required.');
  const bounds = boundsOfGeometry(boundaryGeometry);
  const url = new URL(`${USGS_3DEP_INDEX}/${layerId}/query`);
  url.search = new URLSearchParams({
    where: '1=1',
    geometry: [bounds.west, bounds.south, bounds.east, bounds.north].join(','),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
  }).toString();
  const payload = await readJson(
    await fetchImpl(url.toString(), { headers: { Accept: 'application/geo+json, application/json' } }),
    'USGS 3DEP index'
  );
  if (payload?.type !== 'FeatureCollection' || !Array.isArray(payload.features)) {
    throw new Error('USGS 3DEP index did not return a GeoJSON FeatureCollection.');
  }
  return {
    type: 'FeatureCollection',
    features: payload.features,
    metadata: {
      region: 'Lebanon, Missouri, USA',
      source: 'U.S. Geological Survey 3D Elevation Program',
      source_id: `usgs:3dep:${layerId}`,
      source_url: `${USGS_3DEP_INDEX}/${layerId}`,
      retrieved_at: now(),
      query_bounds: bounds,
      feature_count: payload.features.length,
      license: 'Public domain (USGS 3DEP)',
      rights_state: 'APPROVED',
      transient_query_allowed: true,
      persistence_allowed: true,
      offline_cache_allowed: true,
      derivatives_allowed: true,
      redistribution_allowed: true,
      commercial_use_allowed: true,
      terms_url: 'https://www.usgs.gov/3d-elevation-program/about-3dep-products-services',
      rights_reviewed_at: '2026-12-29T00:00:00.000Z',
      rights_expiry: null,
      rights_review_reference: 'USGS 3DEP public-domain product terms; approval scope is limited to USGS 3DEP coverage-index metadata and footprints, not unrelated source layers.',
      validation_state: 'SOURCE_INDEX_INTERSECTION_CONFIRMED',
      boundary_source_id: 'city:COL_RoadsWardsBoundry/1:1',
    },
  };
}

/** Return USGS 3DEP lidar point-cloud project footprints intersecting Lebanon. */
export async function fetchLebanonUsgsLidarCoverage(boundaryGeometry, options = {}) {
  const result = await fetchUsgsIndexLayer(8, boundaryGeometry, {
    ...options,
    outFields: 'workunit,project,ql,collect_start,collect_end,dem_gsd_meters,lpc_pub_date,lpc_link,metadata_link',
  });
  return {
    ...result,
    metadata: {
      ...result.metadata,
      layer: 'Lidar Point Cloud',
      warning: 'An intersecting project footprint confirms indexed project coverage, not that every tile is present, downloaded, or validated for this exact AOI.',
    },
  };
}

/** Return USGS 3DEP 1-meter DEM project footprints intersecting Lebanon. */
export async function fetchLebanonUsgsOneMeterDemCoverage(boundaryGeometry, options = {}) {
  const result = await fetchUsgsIndexLayer(18, boundaryGeometry, options);
  return {
    ...result,
    metadata: {
      ...result.metadata,
      layer: '1 Meter DEM',
      warning: 'An intersecting index footprint is not a substitute for checking individual downloadable raster tiles and their nodata coverage.',
    },
  };
}

function normalizeBuildingWay(element, boundaryGeometry, retrievedAt) {
  if (element?.type !== 'way' || !element.tags?.building || !Array.isArray(element.geometry)) return null;
  const ring = element.geometry.map((point) => [Number(point.lon), Number(point.lat)]);
  if (ring.length < 4 || ring.some((position) => !validPosition(position))) return null;
  if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) return null;
  const buildingGeometry = { type: 'Polygon', coordinates: [ring] };
  if (!polygonIntersectsPolygonGeometry(buildingGeometry, boundaryGeometry)) return null;
  return {
    type: 'Feature',
    id: `osm:way/${element.id}`,
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: {
      source_id: `osm:way/${element.id}`,
      source: 'OpenStreetMap',
      boundary_source_id: 'city:COL_RoadsWardsBoundry/1:1',
      source_version: element.version ?? null,
      source_timestamp: element.timestamp ?? null,
      retrieved_at: retrievedAt,
      license: 'ODbL-1.0',
      attribution: OSM_ATTRIBUTION,
      evidence_class: 'REFERENCE_DATA',
      validation_state: 'UNVERIFIED',
      building_type: String(element.tags.building),
      tags: Object.fromEntries(Object.entries(element.tags).filter(([, value]) =>
        ['string', 'number', 'boolean'].includes(typeof value)
      )),
    },
  };
}

/**
 * Fetch OSM building ways inside the official City of Lebanon boundary.
 * OSM is only a fallback reference source; no footprint is promoted to an
 * authoritative building record. This is a controlled bootstrap/import path,
 * not a high-volume production tile service.
 */
export async function fetchLebanonOsmBuildings({
  fetchImpl = globalThis.fetch,
  now = () => new Date().toISOString(),
  overpassEndpoint = OVERPASS_ENDPOINT,
  boundaryFeatureCollection = null,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  const boundaryCollection = boundaryFeatureCollection || await fetchLebanonOfficialBoundary({ fetchImpl, now });
  const boundaryGeometry = boundaryCollection?.features?.[0]?.geometry;
  if (!isPolygonGeometry(boundaryGeometry)) {
    throw new Error('A valid official Lebanon municipal boundary is required; no building query was run.');
  }

  const bounds = boundsOfGeometry(boundaryGeometry);
  const query = buildOverpassBuildingQuery(bounds);
  const overpassResponse = await fetchImpl(overpassEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', Accept: 'application/json' },
    body: new URLSearchParams({ data: query }).toString(),
  });
  const payload = await readJson(overpassResponse, 'Overpass building query');
  const retrievedAt = now();
  const features = (Array.isArray(payload?.elements) ? payload.elements : [])
    .map((element) => normalizeBuildingWay(element, boundaryGeometry, retrievedAt))
    .filter(Boolean);

  return {
    type: 'FeatureCollection',
    features,
    metadata: {
      region: 'Lebanon, Missouri, USA',
      source: 'OpenStreetMap',
      source_url: 'https://www.openstreetmap.org/',
      attribution: OSM_ATTRIBUTION,
      license: 'ODbL-1.0',
      retrieved_at: retrievedAt,
      boundary_source_id: 'city:COL_RoadsWardsBoundry/1:1',
      query_bounds: bounds,
      feature_count: features.length,
      rights_state: 'MIXED_SOURCE_RIGHTS_UNRESOLVED',
      persistence_allowed: false,
      validation_state: 'UNVERIFIED_REFERENCE_GEOMETRY',
      coverage_warning: 'OSM building completeness and positional accuracy are not guaranteed. These footprints are unverified reference geometry, not authoritative parcel, occupancy, floorplan, or life-safety data.',
    },
  };
}
