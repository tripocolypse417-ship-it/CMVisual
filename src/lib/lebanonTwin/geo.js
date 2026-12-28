/**
 * Lebanon, Missouri digital-twin geospatial intake primitives.
 *
 * OSM is a reference-data bootstrap, not an authoritative parcel/building
 * source. Every returned footprint is explicitly marked UNVERIFIED.
 */
export const LEBANON_QUERY = 'Lebanon, Missouri, USA';
export const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
export const OVERPASS_ENDPOINT = 'https://overpass.kumi.systems/api/interpreter';
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';

const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const validPosition = (position) =>
  Array.isArray(position) && position.length >= 2 &&
  finite(position[0]) && finite(position[1]) &&
  Number(position[0]) >= -180 && Number(position[0]) <= 180 &&
  Number(position[1]) >= -90 && Number(position[1]) <= 90;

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
  const xs = positions.map((p) => Number(p[0]));
  const ys = positions.map((p) => Number(p[1]));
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

export function buildOverpassBuildingQuery(bounds, areaId = null) {
  if (areaId != null) {
    const id = Number(areaId);
    if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError('A valid Overpass area ID is required.');
    return `[out:json][timeout:60];way["building"](area:${id});out meta geom;`;
  }
  const values = [bounds?.south, bounds?.west, bounds?.north, bounds?.east].map(Number);
  if (!values.every(Number.isFinite) || values[0] >= values[2] || values[1] >= values[3]) {
    throw new TypeError('Valid south, west, north, east bounds are required.');
  }
  const [south, west, north, east] = values.map((v) => v.toFixed(6));
  return `[out:json][timeout:60];way["building"](${south},${west},${north},${east});out meta geom;`;
}

function normalizeBuildingWay(element, boundaryGeometry, retrievedAt) {
  if (element?.type !== 'way' || !element.tags?.building || !Array.isArray(element.geometry)) return null;
  const ring = element.geometry.map((point) => [Number(point.lon), Number(point.lat)]);
  if (ring.length < 4 || ring.some((position) => !validPosition(position))) return null;
  if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) return null;
  const centroid = centroidOfRing(ring);
  if (!pointInPolygonGeometry(centroid, boundaryGeometry)) return null;
  return {
    type: 'Feature',
    id: `osm:way/${element.id}`,
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: {
      source_id: `osm:way/${element.id}`,
      source: 'OpenStreetMap',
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
 * Fetch OSM buildings inside a verified Lebanon administrative polygon.
 * Fails closed if Nominatim does not return a Missouri administrative polygon.
 * Pass fetchImpl in tests; callers should cache results and respect OSM usage
 * policies. This public endpoint path is for controlled bootstrap/import only,
 * not a high-volume production tile service.
 */
export async function fetchLebanonOsmBuildings({
  fetchImpl = globalThis.fetch,
  now = () => new Date().toISOString(),
  nominatimEndpoint = NOMINATIM_ENDPOINT,
  overpassEndpoint = OVERPASS_ENDPOINT,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  const searchUrl = new URL(nominatimEndpoint);
  searchUrl.search = new URLSearchParams({
    q: LEBANON_QUERY, format: 'jsonv2', polygon_geojson: '1', limit: '10',
  }).toString();
  const boundaryResponse = await fetchImpl(searchUrl.toString(), { headers: { Accept: 'application/json' } });
  if (!boundaryResponse.ok) throw new Error(`Nominatim boundary lookup failed: HTTP ${boundaryResponse.status}`);
  const candidates = await boundaryResponse.json();
  const boundary = Array.isArray(candidates) ? candidates.find((candidate) =>
    String(candidate?.display_name || '').toLowerCase().includes('missouri') &&
    (candidate?.category ?? candidate?.class) === 'boundary' &&
    candidate?.type === 'administrative' &&
    isPolygonGeometry(candidate?.geojson)
  ) : null;
  if (!boundary) throw new Error('No verified Lebanon, Missouri administrative boundary polygon was returned; no building query was run.');

  const bounds = boundsOfGeometry(boundary.geojson);
  if (String(boundary.osm_type || '').toLowerCase() !== 'relation' || !Number.isSafeInteger(Number(boundary.osm_id))) {
    throw new Error('The resolved municipal boundary has no usable OSM relation ID; no building query was run.');
  }
  const areaId = 3600000000 + Number(boundary.osm_id);
  const query = buildOverpassBuildingQuery(bounds, areaId);
  const overpassResponse = await fetchImpl(overpassEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', Accept: 'application/json' },
    body: new URLSearchParams({ data: query }).toString(),
  });
  if (!overpassResponse.ok) throw new Error(`Overpass building query failed: HTTP ${overpassResponse.status}`);
  const payload = await overpassResponse.json();
  const retrievedAt = now();
  const features = (Array.isArray(payload?.elements) ? payload.elements : [])
    .map((element) => normalizeBuildingWay(element, boundary.geojson, retrievedAt))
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
      boundary_source_id: `osm:relation/${boundary.osm_id}`,
      overpass_area_id: areaId,
      boundary_display_name: boundary.display_name,
      boundary_geometry_type: boundary.geojson.type,
      query_bounds: bounds,
      feature_count: features.length,
      coverage_warning: 'OSM building completeness and positional accuracy are not guaranteed. These footprints are unverified reference geometry, not authoritative parcel, occupancy, floorplan, or life-safety data.',
    },
  };
}
