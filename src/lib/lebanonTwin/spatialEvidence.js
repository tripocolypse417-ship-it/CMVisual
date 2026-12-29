function pointInRing(longitude, latitude, ring) {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = Number(ring[i]?.[0]), yi = Number(ring[i]?.[1]);
    const xj = Number(ring[j]?.[0]), yj = Number(ring[j]?.[1]);
    if (![xi, yi, xj, yj].every(Number.isFinite)) return false;
    const crosses = (yi > latitude) !== (yj > latitude)
      && longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function pointInPolygon(longitude, latitude, rings) {
  if (!Array.isArray(rings) || !rings.length || !pointInRing(longitude, latitude, rings[0])) return false;
  for (const hole of rings.slice(1)) {
    if (pointInRing(longitude, latitude, hole)) return false;
  }
  return true;
}

function pointInGeometry(longitude, latitude, geometry) {
  if (!geometry || typeof geometry !== 'object') return false;
  if (geometry.type === 'Polygon') return pointInPolygon(longitude, latitude, geometry.coordinates);
  if (geometry.type === 'MultiPolygon') {
    return Array.isArray(geometry.coordinates)
      && geometry.coordinates.some(polygon => pointInPolygon(longitude, latitude, polygon));
  }
  if (geometry.type === 'GeometryCollection') {
    return Array.isArray(geometry.geometries)
      && geometry.geometries.some(item => pointInGeometry(longitude, latitude, item));
  }
  return false;
}

/**
 * Point-in-polygon check for GeoJSON boundaries. Coordinates are WGS84
 * longitude/latitude. Returns false for malformed or unsupported geometry.
 */
export function isPointWithinGeoJson(longitude, latitude, geojson) {
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180
    || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) return false;
  if (!geojson || typeof geojson !== 'object') return false;
  if (geojson.type === 'Feature') return pointInGeometry(longitude, latitude, geojson.geometry);
  if (geojson.type === 'FeatureCollection') {
    return Array.isArray(geojson.features)
      && geojson.features.some(feature => pointInGeometry(longitude, latitude, feature?.geometry));
  }
  return pointInGeometry(longitude, latitude, geojson);
}
