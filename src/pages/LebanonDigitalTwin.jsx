import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Popup, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import { ArrowLeft, LocateFixed, Search, RefreshCw, Building2, MapPin, Layers3, AlertTriangle, Download } from 'lucide-react';
import LebanonBuilding3D from '../components/LebanonBuilding3D';
import { buildLebanonWorldModelSnapshot } from '../lib/lebanonTwinWorldModelAdapter';
import { buildUniversalWorldMemoryIndex, searchUniversalWorldMemory, MEMORY_DOMAINS } from '../lib/universalWorldMemory';
import {
  LEBANON_CENTER, CITY_GIS, OSM_ATTRIBUTION, TWIN_METHOD_VERSION,
  arcgisLayerMetadataUrl, arcgisFeatureQueryUrl, safeAddressFields, safeRoadFields, safeHydrantFields,
  buildAddressWhereClause, normalizeFeatureCollection, normalizeOsmBuildings, displayAddress,
} from '../lib/lebanonDigitalTwin';
import 'leaflet/dist/leaflet.css';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const MIN_BUILDING_ZOOM = 15;

function ViewportReporter({ onChange }) {
  const map = useMapEvents({
    moveend() { onChange({ bounds: map.getBounds(), zoom: map.getZoom() }); },
    zoomend() { onChange({ bounds: map.getBounds(), zoom: map.getZoom() }); },
  });
  useEffect(() => { onChange({ bounds: map.getBounds(), zoom: map.getZoom() }); }, [map, onChange]);
  return null;
}

function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target, Math.max(map.getZoom(), 17), { duration: 0.7 });
  }, [map, target]);
  return null;
}

function StatusPill({ children, tone = 'muted' }) {
  const tones = {
    muted: 'border-white/10 bg-white/5 text-slate-300',
    good: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
    warn: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
    bad: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  };
  return <span className={'inline-flex items-center rounded-full border px-2 py-1 text-[10px] tracking-wide ' + tones[tone]}>{children}</span>;
}

export default function LebanonDigitalTwin() {
  const [viewport, setViewport] = useState(null);
  const [roads, setRoads] = useState(null);
  const [addresses, setAddresses] = useState(null);
  const [cityBoundary, setCityBoundary] = useState(null);
  const [wards, setWards] = useState(null);
  const [hydrants, setHydrants] = useState(null);
  const [buildings, setBuildings] = useState(null);
  const [loading, setLoading] = useState(false);
  const [buildingLoading, setBuildingLoading] = useState(false);
  const [error, setError] = useState('');
  const [buildingError, setBuildingError] = useState('');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [flyTarget, setFlyTarget] = useState(null);
  const [selected, setSelected] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [locationMessage, setLocationMessage] = useState('');
  const [viewMode, setViewMode] = useState('map');
  const [memoryQuery, setMemoryQuery] = useState('');
  const [memoryDomain, setMemoryDomain] = useState('all');
  const [showRoads, setShowRoads] = useState(true);
  const [showAddresses, setShowAddresses] = useState(true);
  const [showBuildings, setShowBuildings] = useState(true);
  const requestRef = useRef(0);
  const buildingRequestRef = useRef(0);
  const lastBuildingFetchRef = useRef(0);

  const reportViewport = useCallback(next => setViewport(next), []);

  const loadCityLayers = useCallback(async current => {
    if (!current?.bounds) return;
    const requestId = ++requestRef.current;
    setLoading(true);
    setError('');
    try {
      const retrievedAt = new Date().toISOString();
      const loadLayer = async (layerKey, targetSetter) => {
        const layer = CITY_GIS.layers[layerKey];
        const metadataResponse = await fetch(arcgisLayerMetadataUrl(layer.service, layer.id));
        if (!metadataResponse.ok) throw new Error('City GIS metadata request failed');
        const metadata = await metadataResponse.json();
        if (metadata.error) throw new Error(metadata.error.message || 'City GIS metadata error');
        const fields = Array.isArray(metadata.fields) ? metadata.fields : [];
        const objectIdField = metadata.objectIdField || fields.find(field => field.type === 'esriFieldTypeOID')?.name;
        let selectedFields = objectIdField ? [objectIdField] : ['*'];
        if (layerKey === 'addresses') selectedFields = [...new Set([objectIdField, ...safeAddressFields(fields)].filter(Boolean))];
        if (layerKey === 'roads') selectedFields = [...new Set([objectIdField, ...safeRoadFields(fields)].filter(Boolean))];
        if (layerKey === 'hydrants') selectedFields = [...new Set([objectIdField, ...safeHydrantFields(fields)].filter(Boolean))];
        const url = arcgisFeatureQueryUrl(layer.service, layer.id, current.bounds, { outFields: selectedFields, limit: 2000 });
        const response = await fetch(url);
        if (!response.ok) throw new Error('City GIS feature request failed for ' + layer.label);
        const json = await response.json();
        if (json.error) throw new Error(json.error.message || 'City GIS feature query error');
        const normalized = normalizeFeatureCollection(json, {
          id: 'lebanon-' + layer.service + '-layer-' + layer.id,
          label: layer.label,
          url: CITY_GIS.services[layer.service] + '/' + layer.id,
          evidenceClass: layer.sourceClass,
          sourceLastEditAt: metadata.editingInfo?.dataLastEditDate ? new Date(metadata.editingInfo.dataLastEditDate).toISOString() : null,
        }, retrievedAt);
        if (requestId === requestRef.current) targetSetter(normalized);
      };
      await Promise.all([
        loadLayer('roads', setRoads),
        loadLayer('addresses', setAddresses),
        loadLayer('boundary', setCityBoundary),
        loadLayer('wards', setWards),
        loadLayer('hydrants', setHydrants),
      ]);
      if (requestId === requestRef.current) setLastUpdated(retrievedAt);
    } catch (cause) {
      if (requestId === requestRef.current) setError(cause?.message || 'City GIS is unavailable');
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!viewport) return undefined;
    const timer = setTimeout(() => loadCityLayers(viewport), 500);
    return () => clearTimeout(timer);
  }, [viewport, loadCityLayers]);

  const loadBuildings = useCallback(async current => {
    if (!current?.bounds || current.zoom < MIN_BUILDING_ZOOM) {
      setBuildings(null);
      setBuildingError('');
      return;
    }
    const now = Date.now();
    if (now - lastBuildingFetchRef.current < 12000) return;
    lastBuildingFetchRef.current = now;
    const requestId = ++buildingRequestRef.current;
    setBuildingLoading(true);
    setBuildingError('');
    try {
      const bounds = current.bounds;
      const bbox = [bounds.getSouth(), bounds.getWest(), bounds.getNorth(), bounds.getEast()].join(',');
      const q = '[out:json][timeout:20];way["building"](' + bbox + ');out body geom;';
      const response = await fetch(OVERPASS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: q,
      });
      if (!response.ok) throw new Error('OpenStreetMap building query unavailable');
      const json = await response.json();
      const collection = normalizeOsmBuildings(json);
      if (requestId === buildingRequestRef.current) setBuildings(collection);
    } catch (cause) {
      if (requestId === buildingRequestRef.current) setBuildingError(cause?.message || 'Building footprint data unavailable');
    } finally {
      if (requestId === buildingRequestRef.current) setBuildingLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!viewport) return undefined;
    const timer = setTimeout(() => loadBuildings(viewport), 1600);
    return () => clearTimeout(timer);
  }, [viewport, loadBuildings]);

  const searchAddress = async event => {
    event?.preventDefault();
    const term = query.trim();
    if (term.length < 3) {
      setSearchError('Enter at least three characters.');
      return;
    }
    setSearching(true);
    setSearchError('');
    try {
      const layer = CITY_GIS.layers.addresses;
      const metadataResponse = await fetch(arcgisLayerMetadataUrl(layer.service, layer.id));
      const metadata = await metadataResponse.json();
      if (!metadataResponse.ok || metadata.error) throw new Error('Address directory is unavailable.');
      const fields = metadata.fields || [];
      const where = buildAddressWhereClause(fields, term);
      if (!where) throw new Error('The city address layer does not expose a searchable address field.');
      const objectIdField = metadata.objectIdField || fields.find(field => field.type === 'esriFieldTypeOID')?.name;
      const selectedFields = [...new Set([objectIdField, ...safeAddressFields(fields)].filter(Boolean))];
      const url = arcgisFeatureQueryUrl(layer.service, layer.id, null, { where, outFields: selectedFields, limit: 20 });
      const response = await fetch(url);
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error?.message || 'Address search failed.');
      if (!Array.isArray(result.features) || !result.features.length) throw new Error('No matching city address points were returned.');
      const feature = result.features[0];
      const coords = feature.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) throw new Error('The matching address has no usable geographic point.');
      setFlyTarget([coords[1], coords[0]]);
      setSelected({ kind: 'address', feature });
      setAddresses(normalizeFeatureCollection(result, {
        id: 'lebanon-' + layer.service + '-layer-' + layer.id,
        label: layer.label,
        url: CITY_GIS.services[layer.service] + '/' + layer.id,
        evidenceClass: layer.sourceClass,
        sourceLastEditAt: metadata.editingInfo?.dataLastEditDate ? new Date(metadata.editingInfo.dataLastEditDate).toISOString() : null,
      }));
    } catch (cause) {
      setSearchError(cause?.message || 'Address search failed.');
    } finally {
      setSearching(false);
    }
  };

  const exportWorldModelSnapshot = () => {
    const snapshot = buildLebanonWorldModelSnapshot({
      layers: { roads, addresses, cityBoundary, wards, hydrants, buildings },
      capturedAt: new Date().toISOString(),
    });
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'waveradar-lebanon-twin-snapshot.json';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const locateMe = () => {
    if (!navigator.geolocation) {
      setLocationMessage('Location services are not available in this browser.');
      return;
    }
    setLocationMessage('Requesting device location permission…');
    navigator.geolocation.getCurrentPosition(
      position => {
        setFlyTarget([position.coords.latitude, position.coords.longitude]);
        setLocationMessage('Device location acquired. Accuracy: ' + Math.round(position.coords.accuracy) + ' m. This is a phone GNSS reading, not survey ground truth.');
      },
      cause => setLocationMessage('Location unavailable: ' + (cause.message || 'permission denied')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  };

  const addressFeatures = useMemo(() => addresses?.features || [], [addresses]);
  const roadFeatures = useMemo(() => roads?.features || [], [roads]);
  const hydrantFeatures = useMemo(() => hydrants?.features || [], [hydrants]);
  const boundaryFeatures = useMemo(() => cityBoundary?.features || [], [cityBoundary]);
  const wardFeatures = useMemo(() => wards?.features || [], [wards]);
  const buildingFeatures = useMemo(() => buildings?.features || [], [buildings]);
  const roadStyle = useMemo(() => ({ color: '#38bdf8', weight: 2, opacity: 0.72 }), []);
  const boundaryStyle = useMemo(() => ({ color: '#f8fafc', weight: 2.5, opacity: 0.9, fillOpacity: 0 }), []);
  const wardStyle = useMemo(() => ({ color: '#a78bfa', weight: 1.2, opacity: 0.75, fillColor: '#8b5cf6', fillOpacity: 0.035 }), []);
  const buildingStyle = useMemo(() => ({ color: '#34d399', weight: 1.2, opacity: 0.9, fillColor: '#10b981', fillOpacity: 0.16 }), []);

  // Universal Memory is a rebuildable index over the current viewport snapshot.
  // No canonical event feed is connected here yet; event memory remains empty.
  const memorySnapshot = useMemo(() => buildLebanonWorldModelSnapshot({
    layers: { roads, addresses, cityBoundary, wards, hydrants, buildings },
    capturedAt: lastUpdated || '1970-01-01T00:00:00.000Z',
  }), [roads, addresses, cityBoundary, wards, hydrants, buildings, lastUpdated]);
  const memoryIndex = useMemo(() => buildUniversalWorldMemoryIndex({
    worldSnapshot: memorySnapshot,
    indexedAt: lastUpdated || '1970-01-01T00:00:00.000Z',
  }), [memorySnapshot, lastUpdated]);
  const memorySearch = useMemo(() => searchUniversalWorldMemory(memoryIndex, {
    query: memoryQuery,
    domains: memoryDomain === 'all' ? MEMORY_DOMAINS : [memoryDomain],
    regionId: 'lebanon-mo-us',
    limit: 8,
  }), [memoryIndex, memoryQuery, memoryDomain]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-emerald-400/15 bg-slate-950/95 px-4 py-3">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/5" aria-label="Back to WaveRadar"><ArrowLeft size={17}/></Link>
            <div>
              <div className="text-[10px] tracking-[0.24em] text-emerald-300">WAVERADAR / WIS</div>
              <h1 className="font-display text-sm font-bold tracking-wide sm:text-lg">LEBANON DIGITAL TWIN</h1>
              <div className="text-[10px] text-slate-500">Laclede County, Missouri · geographic baseline V1</div>
            </div>
          </div>
          <StatusPill tone="warn">RESEARCH / NOT OPERATIONAL</StatusPill>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1600px] gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="min-w-0 overflow-hidden rounded-xl border border-emerald-400/20 bg-slate-900">
          <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3">
            <form onSubmit={searchAddress} className="flex min-w-[230px] flex-1 gap-2">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"/>
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search a Lebanon / Laclede address" className="w-full rounded-lg border border-white/10 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-emerald-400/50"/>
              </div>
              <button disabled={searching} className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 text-xs text-emerald-200 disabled:opacity-50">{searching ? 'SEARCHING' : 'FIND'}</button>
            </form>
            <button onClick={locateMe} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5"><LocateFixed size={14}/> MY LOCATION</button>
            <button onClick={() => setViewMode('map')} className={'rounded-lg border px-3 py-2 text-xs ' + (viewMode === 'map' ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200' : 'border-white/10 text-slate-400')}>2D MAP</button>
            <button onClick={() => setViewMode('3d')} className={'rounded-lg border px-3 py-2 text-xs ' + (viewMode === '3d' ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200' : 'border-white/10 text-slate-400')}>3D MASSING</button>
            <button onClick={() => viewport && loadCityLayers(viewport)} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5"><RefreshCw size={14}/> REFRESH</button>
            <button onClick={exportWorldModelSnapshot} disabled={loading || !(roads || addresses || cityBoundary || wards || hydrants || buildings)} className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200 disabled:opacity-40"><Download size={14}/> WIS SNAPSHOT</button>
          </div>

          {searchError && <div className="border-b border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs text-amber-200">{searchError}</div>}
          {locationMessage && <div className="border-b border-white/10 px-3 py-2 text-[11px] text-slate-400">{locationMessage}</div>}

          <div className="relative h-[68vh] min-h-[440px] w-full">
            {viewMode === 'map' ? (
              <MapContainer center={LEBANON_CENTER} zoom={14} minZoom={10} maxZoom={19} zoomControl={false} className="h-full w-full" preferCanvas>
                <TileLayer attribution={OSM_ATTRIBUTION} url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}/>
                <ZoomControl position="bottomright"/>
                <ViewportReporter onChange={reportViewport}/>
                <FlyTo target={flyTarget}/>
                {cityBoundary && <GeoJSON data={cityBoundary} style={boundaryStyle}/>}
                {wards && <GeoJSON data={wards} style={wardStyle}/>}
                {showRoads && roads && <GeoJSON data={roads} style={roadStyle} onEachFeature={(feature, layer) => {
                  const roadName = [feature.properties?.FENAME, feature.properties?.FETYPE].filter(Boolean).join(' ') || 'Mapped road segment';
                  layer.on({ click: () => setSelected({ kind: 'road', feature }) });
                  layer.bindTooltip(roadName, { sticky: true });
                }}/>}
              {hydrantFeatures.map((feature, index) => {
                const coordinates = feature.geometry?.coordinates;
                if (feature.geometry?.type !== 'Point' || !Array.isArray(coordinates) || coordinates.length < 2) return null;
                return <CircleMarker key={feature.id || 'fire-' + index} center={[coordinates[1], coordinates[0]]} radius={7} pathOptions={{ color: '#fecaca', weight: 2, fillColor: '#dc2626', fillOpacity: 0.9 }} eventHandlers={{ click: () => setSelected({ kind: 'fire-hydrant', feature }) }}>
                  <Popup><div className="text-xs"><strong>Public fire hydrant location</strong><br/>{feature.properties?.AnnoID || 'Asset ID unavailable'}<br/>City public hydrant view. Flow, pressure, inspection status and availability are not included in this map.</div></Popup>
                </CircleMarker>;
              })}
                {showBuildings && buildings && <GeoJSON data={buildings} style={buildingStyle} onEachFeature={(feature, layer) => {
                  layer.on({ click: () => setSelected({ kind: 'building', feature }) });
                  layer.bindTooltip(feature.properties?.name || feature.properties?.address || 'Mapped building footprint', { sticky: true });
                }}/>}
                {showAddresses && addressFeatures.map((feature, index) => {
                  const coordinates = feature.geometry?.coordinates;
                  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
                  return <CircleMarker key={feature.id || index} center={[coordinates[1], coordinates[0]]} radius={4} pathOptions={{ color: '#fbbf24', weight: 1, fillColor: '#f59e0b', fillOpacity: 0.8 }} eventHandlers={{ click: () => setSelected({ kind: 'address', feature }) }}>
                    <Popup><div className="text-xs"><strong>{displayAddress(feature.properties)}</strong><br/>City GIS address point<br/><span>Reference data only; not independently surveyed.</span></div></Popup>
                  </CircleMarker>;
                })}
              </MapContainer>
            ) : <LebanonBuilding3D buildings={buildings} />}

            <div className="pointer-events-none absolute left-3 top-3 z-[500] flex flex-wrap gap-2">
              <StatusPill tone={loading ? 'warn' : error ? 'bad' : 'good'}>{loading ? 'SYNCING CITY GIS' : error ? 'CITY GIS UNAVAILABLE' : 'CITY GIS CONNECTED'}</StatusPill>
              <StatusPill>{addressFeatures.length} ADDRESS POINTS</StatusPill>
              <StatusPill>{roadFeatures.length} ROAD FEATURES</StatusPill>
              <StatusPill>{hydrantFeatures.length} HYDRANTS</StatusPill>
              <StatusPill>{boundaryFeatures.length} CITY BOUNDARY</StatusPill>
              <StatusPill>{wardFeatures.length} WARDS</StatusPill>
              <StatusPill>{buildingFeatures.length} OSM BUILDINGS</StatusPill>
            </div>
            {loading && <div className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-lg border border-amber-300/20 bg-slate-950/90 px-3 py-2 text-[10px] text-amber-200">Loading visible-area geographic records…</div>}
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-3 py-2 text-[10px] text-slate-400">
            {viewMode === 'map' && <label className="flex items-center gap-2"><input type="checkbox" checked={showRoads} onChange={e => setShowRoads(e.target.checked)}/> City roads</label>}
            {viewMode === 'map' && <label className="flex items-center gap-2"><input type="checkbox" checked={showAddresses} onChange={e => setShowAddresses(e.target.checked)}/> City address points</label>}
            {viewMode === 'map' && <label className="flex items-center gap-2"><input type="checkbox" checked={showBuildings} onChange={e => setShowBuildings(e.target.checked)}/> OSM building footprints</label>}
            <span className="ml-auto">{viewMode === '3d' ? '3D height source: explicit source tags only' : 'Building fetch: ' + (viewport?.zoom >= MIN_BUILDING_ZOOM ? (buildingLoading ? 'loading' : buildingError ? 'unavailable' : 'zoom-dependent') : 'zoom in to level 15+')}</span>
          </div>
        </section>

        <aside className="space-y-3">
          <section className="rounded-xl border border-emerald-400/20 bg-slate-900 p-3">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-widest text-emerald-300"><Layers3 size={15}/> WORLD MODEL STATUS</div>
            <div className="space-y-3">
              <div><div className="text-[10px] text-slate-500">GEOGRAPHIC REFERENCE</div><div className="text-sm">Lebanon, Missouri</div><StatusPill tone="good">REAL MAP BASE LAYER</StatusPill></div>
              <div><div className="text-[10px] text-slate-500">CITY ADDRESS / ROAD DATA</div><div className="text-sm">{error ? 'Unavailable' : 'Public City GIS reference'}</div><StatusPill tone={error ? 'bad' : 'warn'}>{error ? 'NOT LOADED' : 'NOT INDEPENDENTLY VERIFIED'}</StatusPill></div>
              <div><div className="text-[10px] text-slate-500">FIRE HYDRANTS</div><div className="text-sm">{hydrantFeatures.length} public hydrant points in view</div><StatusPill tone="warn">LOCATION ONLY · NO FLOW / STATUS</StatusPill></div>
              <div><div className="text-[10px] text-slate-500">BUILDING GEOMETRY</div><div className="text-sm">{buildingFeatures.length} mapped footprints in view</div><StatusPill tone="warn">OSM COVERAGE INCOMPLETE</StatusPill></div>
              <div><div className="text-[10px] text-slate-500">BUILDING HEIGHT / INTERIORS</div><div className="text-sm">Unknown unless explicitly mapped or supplied</div><StatusPill tone="warn">NOT ESTABLISHED</StatusPill></div>
              <div><div className="text-[10px] text-slate-500">SENSORS / LIVE INCIDENTS / PREDICTIONS</div><div className="text-sm">No authorized live feed connected</div><StatusPill>NOT CONNECTED</StatusPill></div>
            </div>
          </section>

          <section className="rounded-xl border border-sky-400/20 bg-slate-900 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest text-sky-300"><Layers3 size={15}/> UNIVERSAL MEMORY</div>
            <div className="mb-2 text-[10px] text-slate-500">Local, rebuildable index · current viewport only · not the authoritative evidence ledger</div>
            <div className="grid grid-cols-3 gap-2">
              {['world', 'evidence', 'event'].map(domain => (
                <div key={domain} className="rounded-lg border border-white/10 bg-slate-950/60 p-2">
                  <div className="text-[9px] uppercase tracking-wide text-slate-500">{domain}</div>
                  <div className="text-lg font-semibold text-slate-100">{memoryIndex.counts[domain] || 0}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input value={memoryQuery} onChange={event => setMemoryQuery(event.target.value)} placeholder="Search indexed places and sources" aria-label="Search Universal Memory" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-950 px-2 py-2 text-[11px] text-white outline-none focus:border-sky-400/50"/>
              <select value={memoryDomain} onChange={event => setMemoryDomain(event.target.value)} aria-label="Memory domain" className="max-w-[105px] rounded-lg border border-white/10 bg-slate-950 px-2 text-[10px] text-slate-300">
                <option value="all">All domains</option>
                {MEMORY_DOMAINS.map(domain => <option key={domain} value={domain}>{domain}</option>)}
              </select>
            </div>
            <div className="mt-2 space-y-2">
              {memorySearch.results.length ? memorySearch.results.map(({ record }) => (
                <div key={record.memory_id} className="rounded-lg border border-white/10 bg-slate-950/50 p-2">
                  <div className="text-[11px] font-medium text-slate-100">{record.title}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <StatusPill>{record.domain.toUpperCase()}</StatusPill>
                    <StatusPill tone="warn">{record.evidence_class}</StatusPill>
                    <StatusPill>{record.integrity_state}</StatusPill>
                  </div>
                  <div className="mt-1 text-[9px] text-slate-500">{record.source_refs.length} source reference(s) · {record.region_id || 'region unassigned'}</div>
                </div>
              )) : <div className="rounded-lg border border-dashed border-white/10 p-3 text-[10px] text-slate-500">{memoryQuery ? 'No matching indexed records.' : 'No geographic records loaded yet. Refresh the map to build the viewport index.'}</div>}
            </div>
            <div className="mt-2 text-[9px] leading-relaxed text-slate-500">
              {memoryIndex.controls.source_records_mutated ? 'Source mutation detected.' : 'Source records unchanged.'}
              {' '}Semantic retrieval, persistent encrypted storage and authenticated incident events are not connected in this version.
            </div>
          </section>

          <section className="rounded-xl border border-white/10 bg-slate-900 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest text-sky-300"><MapPin size={15}/> SELECTED FEATURE</div>
            {selected ? <div className="space-y-2 text-xs">
              <div className="font-semibold text-white">{selected.kind === 'building' ? (selected.feature.properties?.name || 'Mapped building footprint') : displayAddress(selected.feature.properties)}</div>
              <div className="text-slate-400">Feature class: {selected.kind}</div>
              <div className="text-slate-400">Source: {selected.feature.properties?._twin?.sourceName || 'City of Lebanon GIS'}</div>
              {selected.kind === 'road' && <div className="text-slate-300">Source speed field: {selected.feature.properties?.SPEED ?? 'unknown'} · One-way: {selected.feature.properties?.ONEWAY || 'unknown'} · Snow route: {selected.feature.properties?.Snow_Route || 'unknown'}</div>}
              {selected.kind === 'fire-hydrant' && <div className="text-slate-300">Asset: {selected.feature.properties?.AnnoID || 'unknown'} · Line diameter: {selected.feature.properties?.Line_Diam || 'unknown'}</div>}
              <div className="text-[10px] text-slate-500">Source last edit: {selected.feature.properties?._twin?.sourceLastEditAt ? new Date(selected.feature.properties._twin.sourceLastEditAt).toLocaleDateString() : 'not supplied'}</div>
              <div className="text-slate-500">Evidence class: public reference data; not independently verified.</div>
              {selected.kind === 'fire-hydrant' && <div className="text-amber-200">Location and basic asset reference only. No flow, pressure, inspection or current availability is loaded.</div>}
            </div> : <div className="text-xs text-slate-500">Select a mapped address or building footprint to inspect its source classification.</div>}
          </section>

          <section className="rounded-xl border border-white/10 bg-slate-900 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest text-amber-200"><AlertTriangle size={15}/> DATA LIMITATIONS</div>
            <ul className="list-disc space-y-2 pl-4 text-[11px] leading-relaxed text-slate-400">
              <li>City GIS and OpenStreetMap coverage may be incomplete or stale.</li>
              <li>Mapped footprints do not establish building height, floor count, room layout or safe access.</li>
              <li>Phone GNSS is an observation with reported accuracy, not survey ground truth.</li>
              <li>No sensor coverage, occupancy, hazard state or emergency route is inferred from map presence.</li>
              <li>Hydrant flow, pressure and inspection attributes are deliberately not ingested in this version.</li>
              <li>Historical and predicted states are not yet connected to this geographic view.</li>
            </ul>
          </section>

          <section className="rounded-xl border border-white/10 bg-slate-900 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest text-slate-300"><Building2 size={15}/> SOURCE REGISTER</div>
            <a className="block text-xs text-sky-300 underline" href={CITY_GIS.officialMaps} target="_blank" rel="noreferrer" >City of Lebanon official maps and GIS</a>
            <a className="mt-2 block text-xs text-sky-300 underline" href={CITY_GIS.countyGisDirectory} target="_blank" rel="noreferrer">Laclede County GIS directory (sign-in required for feature queries)</a>
            <a className="mt-2 block text-xs text-sky-300 underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap attribution and license</a>
            <div className="mt-3 rounded-lg border border-emerald-400/15 bg-emerald-400/5 p-2 text-[10px] text-emerald-200">WIS WorldModelSnapshot export: reference-only, current viewport, no live write.</div>
            <div className="mt-3 text-[10px] text-slate-500">Method {TWIN_METHOD_VERSION}</div>
            <div className="text-[10px] text-slate-500">Last query: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : 'not yet loaded'}</div>
            {buildingError && <div className="mt-2 text-[10px] text-amber-200">{buildingError}</div>}
          </section>
        </aside>
      </main>
      <footer className="mx-auto flex max-w-[1600px] items-center justify-between px-4 pb-4 text-[10px] text-slate-600">
        <span>WIS geographic twin · V1 baseline · no operational reliance</span>
        <Link to="/" className="text-emerald-300 hover:underline">Return to WaveRadar</Link>
      </footer>
    </div>
  );
}
