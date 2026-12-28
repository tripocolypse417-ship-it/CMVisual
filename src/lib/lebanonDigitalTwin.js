export const LEBANON_CENTER = [37.6806, -92.6638];

export const CITY_GIS = {
  services: {
    roads: 'https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/COL_RoadsWardsBoundry/FeatureServer',
    addresses: 'https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/EnergovWMP_Map/FeatureServer',
    hydrants: 'https://services2.arcgis.com/wtqvuAomubgNu4Q2/arcgis/rest/services/Lebanon_Fire_Hydrants_Public/FeatureServer',
  },
  layers: {
    roads: { service: 'roads', id: 0, label: 'City of Lebanon road centerlines', sourceClass: 'PUBLIC_CITY_GIS' },
    boundary: { service: 'roads', id: 1, label: 'City of Lebanon corporate boundary', sourceClass: 'PUBLIC_CITY_GIS' },
    wards: { service: 'roads', id: 2, label: 'City of Lebanon ward boundaries', sourceClass: 'PUBLIC_CITY_GIS' },
    addresses: { service: 'addresses', id: 0, label: 'City of Lebanon address points', sourceClass: 'PUBLIC_CITY_GIS' },
    hydrants: { service: 'hydrants', id: 0, label: 'City of Lebanon public fire hydrant view', sourceClass: 'PUBLIC_CITY_GIS_VIEW' },
  },
  officialMaps: 'https://www.lebanonmissouri.org/366/Maps',
  countyGisDirectory: 'https://lacledegis.integritygis.com/Geocortex/Essentials/REST/sites/Laclede_County_MO/map',
};

export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
export const TWIN_METHOD_VERSION = 'lebanon-twin-v1.1.0';

export function arcgisLayerMetadataUrl(serviceKey, layerId) {
  return CITY_GIS.services[serviceKey] + '/' + layerId + '?f=pjson';
}

export function arcgisFeatureQueryUrl(serviceKey, layerId, bounds, options = {}) {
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
  return CITY_GIS.services[serviceKey] + '/' + layerId + '/query?' + params.toString();
}

const SAFE_ADDRESS_FIELDS = new Set([
  'address', 'fulladdr', 'siteaddress', 'streetaddress', 'street',
  'prim_num', 'pre_dir', 'str_nam', 'str_type', 'suf_dir',
  'city', 'st', 'zip5', 'housenumbe', 'prefix', 'name', 'type',
]);
const SAFE_HYDRANT_FIELDS = new Set(['annoid', 'line_diam', 'cad_location', 'gridnaming']);
const SAFE_ROAD_FIELDS = new Set([
  'fename', 'fetype', 'speed', 'oneway', 'streetname', 'streettype',
  'streetall', 'snow_route', 'classified',
]);

export function safeAddressFields(fields = []) {
  return fields.map(field => field && field.name)
    .filter(name => typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name))
    .filter(name => SAFE_ADDRESS_FIELDS.has(name.toLowerCase()));
}

export function safeRoadFields(fields = []) {
  return fields.map(field => field && field.name)
    .filter(name => typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name))
    .filter(name => SAFE_ROAD_FIELDS.has(name.toLowerCase()));
}

export function safeHydrantFields(fields = []) {
  return fields.map(field => field && field.name)
    .filter(name => typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name))
    .filter(name => SAFE_HYDRANT_FIELDS.has(name.toLowerCase()));
}

export function buildAddressWhereClause(fields, query) {
  const term = String(query || '').trim().replace(/'/g, "''");
  if (term.length < 3) return null;
  const candidates = safeAddressFields(fields).filter(name => /^(address|fulladdr|siteaddress|streetaddress|street)$/i.test(name));
  if (!candidates.length) return null;
  return '(' + candidates.map(name => name + " LIKE '%" + term + "%'").join(' OR ') + ')';
}

export function normalizeFeature(feature, source, retrievedAt = new Date().toISOString()) {
  if (!feature || typeof feature !== 'object' || !feature.geometry) return null;
  return {
    type: 'Feature',
    id: feature.id ?? feature.properties?.OBJECTID ?? feature.properties?.FID ?? null,
    geometry: feature.geometry,
    properties: {
      ...(feature.properties || {}),
      _twin: {
        sourceId: source.id,
        sourceName: source.label,
        sourceUrl: source.url,
        evidenceClass: source.evidenceClass || 'PUBLIC_CITY_GIS',
        sourceLastEditAt: source.sourceLastEditAt || null,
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
  return properties.Address || properties.FULLADDR || properties.SITEADDRESS ||
    properties.ADDRESS || properties.ADDRESS1 || 'Address point';
}

/** True only while a building response belongs to the active, sufficiently zoomed-in request. */
export function isCurrentBuildingRequest(requestId, currentRequestId, zoom, minZoom = 15) {
  return Number.isInteger(requestId)
    && requestId === currentRequestId
    && Number.isFinite(zoom)
    && Number.isFinite(minZoom)
    && zoom >= minZoom;
}

/** Debounce viewport changes while respecting the Overpass request interval. */
export function getBuildingFetchDelay(lastFetchAt, now, minIntervalMs = 12000, debounceMs = 1600) {
  if (![lastFetchAt, now, minIntervalMs, debounceMs].every(Number.isFinite) || lastFetchAt <= 0 || now < lastFetchAt) return debounceMs;
  const remaining = Math.max(0, minIntervalMs - Math.max(0, now - lastFetchAt));
  return Math.max(debounceMs, remaining + (remaining > 0 ? 25 : 0));
}
