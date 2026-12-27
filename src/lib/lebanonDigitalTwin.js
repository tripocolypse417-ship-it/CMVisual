export const LEBANON_CENTER = [37.6806, -92.6638];
export const LACLEDE_GIS = {
  serviceUrl: 'https://services5.integritygis.com/arcgis/rest/services/MO/Laclede_Assessor_Data/MapServer',
  layers: {
    addresses: { id: 1, label: 'Laclede County address points' },
    roads: { id: 2, label: 'Laclede County roads' },
    fireDepartments: { id: 6, label: 'Laclede County fire department reference points' },
  },
  serviceDirectory: 'https://lacledegis.integritygis.com/Geocortex/Essentials/REST/sites/Laclede_County_MO/map',
};
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
export const TWIN_METHOD_VERSION = 'lebanon-twin-v1.0.0';
export function arcgisLayerMetadataUrl(layerId) {
  return LACLEDE_GIS.serviceUrl + '/' + layerId + '?f=pjson';
}
export function arcgisFeatureQueryUrl(layerId, bounds, options = {}) {
  const params = new URLSearchParams({
    where: options.where || '1=1',
    outFields: (options.outFields || ['OBJECTID']).join(','),
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: String(options.limit || 1000),
    spatialRel: 'esriSpatialRelIntersects',
  });
  if (bounds) {
    params.set('geometry', [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()].join(','));
    params.set('geometryType', 'esriGeometryEnvelope');
    params.set('inSR', '4326');
  }
  return LACLEDE_GIS.serviceUrl + '/' + layerId + '/query?' + params.toString();
}
export function safeAddressFields(fields = []) {
  const safe = fields.map(field => field && field.name)
    .filter(name => typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name));
  return safe.filter(name => /address|addr|site|street|location|place/i.test(name)).slice(0, 6);
}
export function safeLabelFields(fields = []) {
  return fields.map(field => field && field.name)
    .filter(name => typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && /name|station|fire|dept|facility|label/i.test(name))
    .slice(0, 6);
}
export function buildAddressWhereClause(fields, query) {
  const term = String(query || '').trim().replace(/'/g, "''");
  if (term.length < 3) return null;
  const candidates = safeAddressFields(fields);
  if (!candidates.length) return null;
  return '(' + candidates.map(name => name + " LIKE '%" + term + "%'").join(' OR ') + ')';
}
export function normalizeFeature(feature, source, retrievedAt = new Date().toISOString()) {
  if (!feature || typeof feature !== 'object' || !feature.geometry) return null;
  return {
    type: 'Feature',
    id: feature.id ?? feature.properties?.OBJECTID ?? null,
    geometry: feature.geometry,
    properties: {
      ...(feature.properties || {}),
      _twin: {
        sourceId: source.id,
        sourceName: source.label,
        sourceUrl: source.url,
        evidenceClass: 'PUBLIC_GIS_REFERENCE',
        retrievedAt,
        methodVersion: TWIN_METHOD_VERSION,
        operationallyVerified: false,
      },
    },
  };
}
export function normalizeFeatureCollection(collection, source, retrievedAt) {
  if (!collection || collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
    throw new Error('GIS response was not a GeoJSON FeatureCollection');
  }
  return {
    type: 'FeatureCollection',
    features: collection.features.map(feature => normalizeFeature(feature, source, retrievedAt)).filter(Boolean),
  };
}
export function normalizeOsmBuildings(data, retrievedAt = new Date().toISOString()) {
  const elements = Array.isArray(data?.elements) ? data.elements : [];
  const features = elements.filter(element =>
    element.type === 'way' && element.tags?.building &&
    Array.isArray(element.geometry) && element.geometry.length >= 4
  ).map(element => {
    const ring = element.geometry.map(point => [point.lon, point.lat]);
    const first = ring[0], last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
    return {
      type: 'Feature',
      id: 'osm-way-' + element.id,
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: {
        osmId: element.id,
        building: element.tags.building,
        name: element.tags.name || null,
        height: element.tags.height || null,
        levels: element.tags['building:levels'] || null,
        address: [element.tags['addr:housenumber'], element.tags['addr:street']].filter(Boolean).join(' ') || null,
        _twin: {
          sourceId: 'openstreetmap-building-ways',
          sourceName: 'OpenStreetMap mapped building footprints',
          sourceUrl: 'https://www.openstreetmap.org/copyright',
          evidenceClass: 'PUBLIC_VOLUNTEER_MAP_DATA',
          retrievedAt,
          methodVersion: TWIN_METHOD_VERSION,
          operationallyVerified: false,
          geometryCompleteness: 'UNKNOWN',
        },
      },
    };
  });
  return { type: 'FeatureCollection', features };
}
export function displayAddress(properties = {}) {
  const candidate = Object.entries(properties).find(([key, value]) =>
    /address|addr|site|location/i.test(key) && typeof value === 'string' && value.trim()
  );
  return candidate ? candidate[1] : properties.FULLADDR || properties.ADDRESS || properties.ADDRESS1 || 'Address point';
}
