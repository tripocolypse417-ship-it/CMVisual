import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, GeoJSON, Circle, CircleMarker, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowLeft, Building2, MapPinned, Map as MapIcon, Layers3,
  Mountain, RefreshCw, ShieldAlert, Database, Eye, EyeOff,
} from 'lucide-react';
import {
  fetchLebanonCityLayer,
  fetchLebanonOfficialBoundary,
  fetchLebanonMicrosoftBuildingFootprints,
  fetchLebanonOsmBuildings,
  fetchLebanonUsgsLidarCoverage,
  fetchLebanonUsgsOneMeterDemCoverage,
} from '../lib/lebanonTwin/geo.js';
import { buildLebanonTwinWorkspace } from '../lib/lebanonTwinWorkspace.js';
import { isPointWithinGeoJson } from '../lib/lebanonTwin/spatialEvidence.js';
import { buildPersistableLebanonSnapshot, canExportLebanonSnapshot } from '../lib/lebanonTwin/snapshotPersistence.js';
import { nativeEvidenceStore } from '../lib/nativeEvidenceStore.js';
import { createEvidenceJournalRepository } from '../lib/evidenceJournalRepository.js';

const CITY_CENTER = [37.6806, -92.6638];
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap">Report a map issue</a>';
const evidenceRepository = createEvidenceJournalRepository(nativeEvidenceStore);

function FitToBoundary({ data }) {
  const map = useMap();
  React.useEffect(() => {
    if (!data?.features?.length) return;
    const bounds = L.geoJSON(data).getBounds();
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.04), { maxZoom: 14 });
  }, [data, map]);
  return null;
}


function formatAddress(properties = {}) {
  const direct = properties.Address || properties.TsAddress;
  if (direct) return String(direct);
  return [
    properties.PRIM_NUM, properties.SUF_NUM, properties.PRE_DIR,
    properties.STR_NAM, properties.STR_TYPE, properties.SUF_DIR,
    properties.UNIT_TYPE, properties.UNIT_NUM, properties.CITY,
    properties.ST, properties.ZIP5,
  ].filter((part) => part != null && String(part).trim()).join(' ');
}

function FlyToFeature({ feature }) {
  const map = useMap();
  React.useEffect(() => {
    if (!feature?.geometry) return;
    if (feature.geometry.type === 'Point') {
      const [longitude, latitude] = feature.geometry.coordinates;
      map.flyTo([latitude, longitude], 17, { duration: 0.8 });
      return;
    }
    const bounds = L.geoJSON(feature).getBounds();
    if (bounds.isValid()) map.flyToBounds(bounds.pad(0.5), { maxZoom: 18, duration: 0.8 });
  }, [feature, map]);
  return null;
}

function countOf(data) {
  return Number(data?.metadata?.feature_count ?? data?.features?.length ?? 0);
}

function LayerStatus({ label, data, tone = 'text-slate-300' }) {
  if (!data) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/5 py-1.5 text-[11px]">
      <span className={tone}>{label}</span>
      <span className="font-mono text-white/65">{countOf(data).toLocaleString()} features</span>
    </div>
  );
}

export default function LebanonDigitalTwin() {
  const [layers, setLayers] = useState({
    boundary: null, roads: null, addresses: null, zoning: null,
    microsoftBuildings: null, osmBuildings: null, lidar: null, dem: null,
  });
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [basemapVisible, setBasemapVisible] = useState(true);
  const [addressSearch, setAddressSearch] = useState('');
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [selectedBuilding, setSelectedBuilding] = useState(null);
  const [evidenceIncidents, setEvidenceIncidents] = useState([]);
  const [selectedEvidenceIncident, setSelectedEvidenceIncident] = useState('');
  const [evidenceLedger, setEvidenceLedger] = useState(null);
  const [evidenceStatus, setEvidenceStatus] = useState('CHECKING_NATIVE_SQLITE');
  const [savedSnapshots, setSavedSnapshots] = useState([]);
  const [snapshotStatus, setSnapshotStatus] = useState('CHECKING_SNAPSHOT_STORE');
  const [snapshotSaving, setSnapshotSaving] = useState(false);
  const addressMatches = useMemo(() => {
    const query = addressSearch.trim().toLowerCase();
    if (query.length < 2 || !layers.addresses?.features) return [];
    return layers.addresses.features.filter((feature) => formatAddress(feature.properties).toLowerCase().includes(query)).slice(0, 8);
  }, [addressSearch, layers.addresses]);
  useEffect(() => {
    let active = true;
    evidenceRepository.listIncidents().then((result) => {
      if (!active) return;
      if (!result.available) {
        setEvidenceStatus('NATIVE_SQLITE_UNAVAILABLE');
        return;
      }
      const incidents = Array.isArray(result.incidents) ? result.incidents : [];
      setEvidenceIncidents(incidents);
      setEvidenceStatus(incidents.length ? 'NATIVE_SQLITE_READY' : 'NO_LOCAL_INCIDENTS');
      if (incidents[0]?.incidentId) setSelectedEvidenceIncident(incidents[0].incidentId);
    }).catch(() => {
      if (active) setEvidenceStatus('NATIVE_SQLITE_READ_FAILED');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    nativeEvidenceStore.listSnapshots({ regionId: 'lebanon-mo-us', limit: 20 }).then(result => {
      if (!active) return;
      if (!result.available) {
        setSnapshotStatus('NATIVE_SNAPSHOT_STORE_UNAVAILABLE');
        return;
      }
      const snapshots = Array.isArray(result.snapshots) ? result.snapshots : [];
      setSavedSnapshots(snapshots);
      setSnapshotStatus(`SAVED SNAPSHOTS: ${snapshots.length} · INDEX METADATA UNVERIFIED UNTIL READ`);
    }).catch(() => {
      if (active) setSnapshotStatus('NATIVE_SNAPSHOT_STORE_UNAVAILABLE');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedEvidenceIncident) {
      setEvidenceLedger(null);
      return undefined;
    }
    let active = true;
    setEvidenceStatus('LOADING_INCIDENT_LEDGER');
    evidenceRepository.loadIncident(selectedEvidenceIncident).then((result) => {
      if (!active) return;
      if (!result.available || !result.ledger) {
        setEvidenceLedger(null);
        setEvidenceStatus('LEDGER_READ_BLOCKED');
        return;
      }
      setEvidenceLedger(result.ledger);
      setEvidenceStatus(`LOADED ${result.loadedCount} EVENTS · DECRYPTED / INDEX MATCH${result.hasMore ? ' · PARTIAL' : ''}`);
    }).catch(() => {
      if (active) {
        setEvidenceLedger(null);
        setEvidenceStatus('LEDGER_READ_FAILED');
      }
    });
    return () => { active = false; };
  }, [selectedEvidenceIncident]);

  const twinWorkspace = useMemo(
    () => buildLebanonTwinWorkspace({ layers, evidenceLedger }),
    [layers, evidenceLedger]
  );
  const persistableSnapshot = useMemo(
    () => buildPersistableLebanonSnapshot({ layers, capturedAt: twinWorkspace.captured_at }),
    [layers, twinWorkspace.captured_at]
  );

  const saveAuthorizedSnapshot = async () => {
    if (!persistableSnapshot.persistence_allowed || snapshotSaving) return;
    setSnapshotSaving(true);
    setSnapshotStatus('SAVING ENCRYPTED RIGHTS-AUTHORIZED SNAPSHOT');
    try {
      const result = await nativeEvidenceStore.storeSnapshot(persistableSnapshot);
      if (!result.available) setSnapshotStatus('NATIVE SNAPSHOT STORE UNAVAILABLE');
      else if (result.duplicate) setSnapshotStatus('SNAPSHOT ALREADY SAVED');
      else if (result.inserted === 1) setSnapshotStatus('ENCRYPTED SNAPSHOT SAVED');
      else setSnapshotStatus('SNAPSHOT WRITE UNCONFIRMED');
      const listed = await nativeEvidenceStore.listSnapshots({ regionId: 'lebanon-mo-us', limit: 20 });
      if (listed.available) setSavedSnapshots(Array.isArray(listed.snapshots) ? listed.snapshots : []);
    } catch (error) {
      setSnapshotStatus(`SNAPSHOT SAVE BLOCKED: ${String(error?.message || error).slice(0, 140)}`);
    } finally {
      setSnapshotSaving(false);
    }
  };

  const restoreAuthorizedSnapshot = async (snapshotId) => {
    setSnapshotStatus('READING ENCRYPTED SNAPSHOT');
    try {
      const result = await nativeEvidenceStore.readSnapshot(snapshotId);
      if (!result.available || !result.found || !result.snapshot) {
        setSnapshotStatus('SNAPSHOT READ UNAVAILABLE');
        return;
      }
      const restoredLayers = Object.fromEntries(result.snapshot.authorized_layers.map(layer => [
        layer.layer_key,
        { type: 'FeatureCollection', features: layer.features, metadata: layer.metadata },
      ]));
      const currentRights = buildPersistableLebanonSnapshot({
        layers: restoredLayers,
        capturedAt: new Date().toISOString(),
      });
      if (!currentRights.persistence_allowed
        || currentRights.authorized_layers.length !== result.snapshot.authorized_layers.length
        || currentRights.blocked_layers.length > 0) {
        setSnapshotStatus('RESTORE BLOCKED · SOURCE RIGHTS NO LONGER PASS CURRENT PERSISTENCE / OFFLINE GATES');
        return;
      }
      setLayers(previous => ({ ...previous, ...restoredLayers }));
      setSnapshotStatus(`RESTORED ${result.snapshot.authorized_layers.length} RIGHTS-RECHECKED LAYERS · BASEMAP / BLOCKED LAYERS NOT INCLUDED`);
    } catch (error) {
      setSnapshotStatus(`SNAPSHOT READ BLOCKED: ${String(error?.message || error).slice(0, 140)}`);
    }
  };

  const exportAuthorizedSnapshot = async (snapshotId) => {
    try {
      const result = await nativeEvidenceStore.readSnapshot(snapshotId);
      if (!result.available || !result.found || !result.snapshot) {
        setSnapshotStatus('SNAPSHOT EXPORT READ UNAVAILABLE');
        return;
      }
      const exportRights = canExportLebanonSnapshot(result.snapshot);
      if (!exportRights.allowed) {
        setSnapshotStatus(`SNAPSHOT EXPORT BLOCKED · ${exportRights.reason}`);
        return;
      }
      const payload = {
        schema: 'waveradar-lebanon-snapshot-export-v1',
        exported_at: new Date().toISOString(),
        snapshot: result.snapshot,
        export_security: 'PLAINTEXT_JSON_EXPORT; this downloaded file is not encrypted.',
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `waveradar-lebanon-snapshot-${snapshotId.replace(/[^a-z0-9._-]/gi, '_')}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSnapshotStatus('PLAINTEXT SNAPSHOT EXPORT CREATED · STORE SECURELY');
    } catch (error) {
      setSnapshotStatus(`SNAPSHOT EXPORT BLOCKED: ${String(error?.message || error).slice(0, 140)}`);
    }
  };

  const ledgerEvents = evidenceLedger?.events ?? [];
  const unknownClockEvents = ledgerEvents.filter(event =>
    event.capturedAt == null || !['UTC', 'UTC_UNIX', 'UNIX_EPOCH_MILLISECONDS'].includes(event.clockDomain)
  ).length;

  const temporalEvents = twinWorkspace.temporal_evidence.events ?? [];
  const mappedGnssEvents = useMemo(() => temporalEvents.filter(event =>
    event.region_scope === 'LEBANON_DECLARED'
    && event.spatial
    && event.spatial.uncertainty_m <= 1000
    && isPointWithinGeoJson(event.spatial.longitude, event.spatial.latitude, layers.boundary)
  ), [temporalEvents, layers.boundary]);
  const declaredOutsideBoundaryEvents = layers.boundary
    ? temporalEvents.filter(event =>
        event.region_scope === 'LEBANON_DECLARED'
        && event.spatial
        && !isPointWithinGeoJson(event.spatial.longitude, event.spatial.latitude, layers.boundary)
      ).length
    : null;
  const unassignedGnssEvents = temporalEvents.filter(event =>
    event.region_scope === 'UNASSIGNED' && event.spatial
  ).length;
  const mappedControlPointEvents = useMemo(() => temporalEvents.filter(event =>
    event.region_scope === 'LEBANON_DECLARED'
    && event.control_point
    && isPointWithinGeoJson(event.control_point.longitude, event.control_point.latitude, layers.boundary)
  ), [temporalEvents, layers.boundary]);
  const lowAccuracyGnssEvents = temporalEvents.filter(event =>
    event.region_scope === 'LEBANON_DECLARED' && event.spatial && event.spatial.uncertainty_m > 1000
  ).length;

  const exportIncidentEvidence = () => {
    if (!evidenceLedger || !selectedEvidenceIncident) return;
    const exportPayload = {
      schema: 'waveradar-evidence-ledger-export-v1',
      exported_at: new Date().toISOString(),
      incident_id: selectedEvidenceIncident,
      ledger: evidenceLedger,
      export_security: 'PLAINTEXT_JSON_EXPORT; the native SQLite database is encrypted at rest, but this downloaded file is not encrypted.',
      limitations: [
        'Export is user-initiated and remains on the device unless the user shares it.',
        'Ledger integrity labels are preserved but not independently verified by this export.',
        'Operator-declared region context is not GPS verification.',
      ],
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `waveradar-evidence-${selectedEvidenceIncident.replace(/[^a-z0-9._-]/gi, '_')}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const buildingRegistry = twinWorkspace.building_registry;
  const selectBuildingFeature = (feature, layer) => layer.on({ click: () => setSelectedBuilding(feature) });

  const loadCityBase = async () => {
    if (loading) return;
    setLoading('city-base');
    setError('');
    setNotice('Querying public City of Lebanon layers. Results remain in browser memory only.');
    const tasks = [
      ['boundary', () => fetchLebanonOfficialBoundary()],
      ['roads', () => fetchLebanonCityLayer('roads')],
      ['addresses', () => fetchLebanonCityLayer('addresses')],
      ['zoning', () => fetchLebanonCityLayer('zoning')],
    ];
    const results = await Promise.allSettled(tasks.map(([, run]) => run()));
    const patch = {};
    const failures = [];
    results.forEach((result, index) => {
      const key = tasks[index][0];
      if (result.status === 'fulfilled') patch[key] = result.value;
      else failures.push(`${key}: ${result.reason?.message || 'request failed'}`);
    });
    setLayers((current) => ({ ...current, ...patch }));
    setNotice(`Loaded ${Object.keys(patch).length}/4 public city layers. Nothing was saved.`);
    if (failures.length) setError(failures.join('\n'));
    setLoading('');
  };

  const ensureBoundary = async () => {
    if (layers.boundary?.features?.[0]?.geometry) return layers.boundary;
    const boundary = await fetchLebanonOfficialBoundary();
    setLayers((current) => ({ ...current, boundary }));
    return boundary;
  };

  const loadMicrosoftBuildings = async () => {
    if (loading) return;
    setLoading('microsoft');
    setError('');
    setNotice('Retrieving ODbL building footprints by object ID and filtering them against the City boundary. This may take a little time.');
    try {
      const boundary = await ensureBoundary();
      const result = await fetchLebanonMicrosoftBuildingFootprints({ boundaryFeatureCollection: boundary });
      setLayers((current) => ({ ...current, microsoftBuildings: result }));
      setNotice(`Loaded ${countOf(result).toLocaleString()} Microsoft/Esri reference footprints. They have no verified height, occupancy, or floor-count attributes.`);
    } catch (e) {
      setError(e?.message || 'Building-footprint retrieval failed.');
    } finally {
      setLoading('');
    }
  };

  const loadOsmBuildings = async () => {
    if (loading) return;
    setLoading('osm');
    setError('');
    setNotice('Retrieving OSM building ways as a separate, unverified reference layer.');
    try {
      const boundary = await ensureBoundary();
      const result = await fetchLebanonOsmBuildings({ boundaryFeatureCollection: boundary });
      setLayers((current) => ({ ...current, osmBuildings: result }));
      setNotice(`Loaded ${countOf(result).toLocaleString()} OSM reference building ways. Completeness and positional accuracy are unknown.`);
    } catch (e) {
      setError(e?.message || 'OSM building retrieval failed.');
    } finally {
      setLoading('');
    }
  };

  const loadElevationCoverage = async () => {
    if (loading) return;
    setLoading('elevation');
    setError('');
    setNotice('Checking USGS 3DEP index footprints only; this does not download or display elevation rasters or point clouds.');
    try {
      const boundary = await ensureBoundary();
      const geometry = boundary.features[0].geometry;
      const [lidar, dem] = await Promise.all([
        fetchLebanonUsgsLidarCoverage(geometry),
        fetchLebanonUsgsOneMeterDemCoverage(geometry),
      ]);
      setLayers((current) => ({ ...current, lidar, dem }));
      setNotice('USGS 3DEP coverage indexes loaded. Project intersection does not prove tile-level coverage or building-height availability.');
    } catch (e) {
      setError(e?.message || 'USGS coverage lookup failed.');
    } finally {
      setLoading('');
    }
  };

  const clearPreview = () => {
    setLayers({
      boundary: null, roads: null, addresses: null, zoning: null,
      microsoftBuildings: null, osmBuildings: null, lidar: null, dem: null,
    });
    setError('');
    setNotice('Preview cleared. No source data was saved.');
  };

  const busy = Boolean(loading);
  const hasAnyLayer = Object.values(layers).some(Boolean);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-white/10 bg-slate-950/95 px-4 py-3">
        <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center justify-between gap-3">
          <div>
            <Link to="/" className="mb-2 inline-flex items-center gap-2 text-[10px] font-mono tracking-widest text-slate-400 hover:text-white">
              <ArrowLeft className="h-3 w-3" /> BACK TO WAVERADAR
            </Link>
            <h1 className="flex items-center gap-2 text-lg font-semibold tracking-wide">
              <MapPinned className="h-5 w-5 text-emerald-400" /> LEBANON DIGITAL TWIN
            </h1>
            <p className="mt-1 text-[10px] font-mono tracking-wider text-slate-500">FIRST PERMANENT WIS GEOGRAPHIC REGION · LACLEDE COUNTY · MISSOURI</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setBasemapVisible((v) => !v)} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-mono text-slate-300 hover:bg-white/5">
              {basemapVisible ? <EyeOff className="mr-1 inline h-3 w-3" /> : <Eye className="mr-1 inline h-3 w-3" />}
              {basemapVisible ? 'HIDE BASEMAP' : 'SHOW BASEMAP'}
            </button>
            <button onClick={clearPreview} disabled={!hasAnyLayer || busy} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-mono text-slate-300 hover:bg-white/5 disabled:opacity-30">
              <RefreshCw className="mr-1 inline h-3 w-3" /> CLEAR PREVIEW
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-screen-2xl gap-4 p-3 lg:grid-cols-[minmax(0,1fr)_320px] lg:p-4">
        <section className="min-w-0">
          <div className="mb-3 rounded-xl border border-amber-400/25 bg-amber-400/5 p-3 text-[11px] leading-relaxed text-amber-100/80">
            <ShieldAlert className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
            <strong className="text-amber-200">REFERENCE PREVIEW ONLY.</strong> City GIS services are publicly queryable, but reuse rights are unresolved. Microsoft/Esri footprints are ODbL and require license review. Nothing is persisted, cached, or treated as validated operational data. Owner mailing-address fields are excluded.
          </div>
          <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
              <div className="flex items-center gap-2 text-[10px] font-mono tracking-widest text-slate-300">
                <MapIcon className="h-3.5 w-3.5 text-emerald-400" /> GEOGRAPHIC REFERENCE VIEW
              </div>
              <div className="text-[9px] font-mono text-slate-500">WGS84 · EPSG:4326 · CITY BOUNDARY CONTROLLED</div>
            </div>
            <div className="h-[62vh] min-h-[420px] w-full">
              <MapContainer center={CITY_CENTER} zoom={12} scrollWheelZoom preferCanvas className="h-full w-full bg-slate-900">
                {basemapVisible && <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />}
                {layers.boundary && <GeoJSON data={layers.boundary} style={{ color: '#22c55e', weight: 3, fillColor: '#22c55e', fillOpacity: 0.035 }} />}
                {layers.zoning && <GeoJSON data={layers.zoning} style={{ color: '#a78bfa', weight: 1, fillColor: '#8b5cf6', fillOpacity: 0.10 }} />}
                {layers.roads && <GeoJSON data={layers.roads} style={{ color: '#38bdf8', weight: 1.5, opacity: 0.85 }} />}
                {layers.microsoftBuildings && <GeoJSON data={layers.microsoftBuildings} style={(feature) => ({ color: selectedBuilding?.id === feature.id ? '#ffffff' : '#fb923c', weight: selectedBuilding?.id === feature.id ? 2 : 0.7, fillColor: '#fb923c', fillOpacity: selectedBuilding?.id === feature.id ? 0.55 : 0.28 })} onEachFeature={selectBuildingFeature} />}
                {layers.osmBuildings && <GeoJSON data={layers.osmBuildings} style={(feature) => ({ color: selectedBuilding?.id === feature.id ? '#ffffff' : '#22d3ee', weight: selectedBuilding?.id === feature.id ? 2 : 0.7, fillColor: '#22d3ee', fillOpacity: selectedBuilding?.id === feature.id ? 0.45 : 0.18 })} onEachFeature={selectBuildingFeature} />}
                {layers.addresses && <GeoJSON data={layers.addresses} pointToLayer={(_feature, latlng) => L.circleMarker(latlng, { radius: 2, color: '#facc15', weight: 0.7, fillColor: '#facc15', fillOpacity: 0.75 })} onEachFeature={(feature, layer) => layer.on({ click: () => setSelectedAddress(feature) })} />}
                {mappedControlPointEvents.map(event => {
                  const observedIsMapped = event.spatial
                    && event.spatial.uncertainty_m <= 1000
                    && isPointWithinGeoJson(event.spatial.longitude, event.spatial.latitude, layers.boundary);
                  return (
                    <React.Fragment key={`control-${event.event_id}`}>
                      {observedIsMapped && <Polyline positions={[
                        [event.control_point.latitude, event.control_point.longitude],
                        [event.spatial.latitude, event.spatial.longitude],
                      ]} pathOptions={{ color: '#f59e0b', dashArray: '4 4', weight: 2 }} />}
                      <CircleMarker center={[event.control_point.latitude, event.control_point.longitude]} radius={6} pathOptions={{ color: '#fef3c7', fillColor: '#d97706', fillOpacity: 0.95, weight: 1 }}>
                        <Popup>
                          <div className="text-xs">
                            <strong>Operator-supplied control point</strong>
                            <div>Source: {event.control_point.source}</div>
                            <div>Verification: {event.control_point.verification_status}</div>
                            <div>Horizontal residual: {event.control_point.horizontal_error_m == null ? 'Not calculated' : `±${event.control_point.horizontal_error_m.toFixed(2)} m`}</div>
                            <div>Reference accuracy: {event.control_point.uncertainty_m == null ? 'Unknown' : `±${event.control_point.uncertainty_m.toFixed(1)} m`}</div>
                            <div>Not independently verified ground truth.</div>
                          </div>
                        </Popup>
                      </CircleMarker>
                    </React.Fragment>
                  );
                })}
                {mappedGnssEvents.map(event => (
                  <React.Fragment key={event.event_id}>
                    <Circle center={[event.spatial.latitude, event.spatial.longitude]} radius={event.spatial.uncertainty_m} pathOptions={{ color: '#38bdf8', fillColor: '#38bdf8', fillOpacity: 0.10, weight: 1 }} />
                    <CircleMarker center={[event.spatial.latitude, event.spatial.longitude]} radius={5} pathOptions={{ color: '#e0f2fe', fillColor: '#0284c7', fillOpacity: 0.95, weight: 1 }}>
                      <Popup>
                        <div className="text-xs">
                          <strong>GNSS evidence · {event.event_id}</strong>
                          <div>Device-reported uncertainty: ±{event.spatial.uncertainty_m.toFixed(1)} m</div>
                          <div>Captured: {event.spatial.observed_at}</div>
                          <div>Region: operator-declared Lebanon</div>
                          <div>Not indoor or room-scale ground truth.</div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  </React.Fragment>
                ))}
                {selectedAddress && <FlyToFeature feature={selectedAddress} />}
                {layers.lidar && <GeoJSON data={layers.lidar} style={{ color: '#f87171', weight: 2, dashArray: '5 4', fillOpacity: 0 }} />}
                {layers.dem && <GeoJSON data={layers.dem} style={{ color: '#fbbf24', weight: 1.5, dashArray: '2 4', fillOpacity: 0 }} />}
                {layers.boundary && <FitToBoundary data={layers.boundary} />}
              </MapContainer>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-white/10 px-3 py-2 text-[9px] font-mono text-slate-500">
              <span className="text-emerald-400">■ CITY BOUNDARY</span>
              <span className="text-sky-400">━ ROADS</span>
              <span className="text-violet-400">■ ZONING</span>
              <span className="text-orange-400">■ MICROSOFT FOOTPRINTS</span>
              <span className="text-cyan-400">■ OSM FOOTPRINTS</span>
              <span className="text-yellow-400">● ADDRESS POINTS</span>
              <span className="text-sky-300">● OPT-IN GNSS EVIDENCE</span>
              <span className="text-amber-300">● OPERATOR CONTROL POINTS</span>
              <span className="text-red-400">┄ 3DEP PROJECT INDEX</span>
            </div>
          </div>
          {notice && <p className="mt-3 text-[11px] text-slate-300">{notice}</p>}
          {error && <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-red-400/20 bg-red-400/5 p-3 text-[10px] text-red-200">{error}</pre>}
        </section>

        <aside className="space-y-3">
          <section className="rounded-xl border border-emerald-300/20 bg-slate-900 p-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-mono tracking-widest text-emerald-300">PERMANENT SNAPSHOT · RIGHTS GATE</div>
                <div className="text-[10px] text-slate-400">Encrypted app-private SQLite. Only layers explicitly approved for persistence AND offline caching are eligible.</div>
              </div>
              <Database className="h-5 w-5 text-emerald-300" />
            </div>
            <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-emerald-300">{persistableSnapshot.authorized_layers.length}</div><div className="text-slate-500">AUTHORIZED LAYERS</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-white">{persistableSnapshot.feature_count.toLocaleString()}</div><div className="text-slate-500">AUTHORIZED FEATURES</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-amber-300">{persistableSnapshot.blocked_layers.length}</div><div className="text-slate-500">BLOCKED LAYERS</div></div>
            </div>
            <div className="space-y-1">
              {persistableSnapshot.authorized_layers.map(layer => <div key={layer.layer_key} className="text-[10px] text-emerald-200">{layer.layer_key} · {layer.features.length.toLocaleString()} features · {layer.metadata.license}</div>)}
              {persistableSnapshot.blocked_layers.map(layer => <div key={layer.layer_key} className="text-[10px] text-amber-200/80">{layer.layer_key} · BLOCKED · {layer.persistence_reason} / {layer.offline_reason}</div>)}
              {!persistableSnapshot.authorized_layers.length && <div className="text-[10px] text-slate-500">No currently loaded source has explicit, reviewed permission for both persistence and offline caching.</div>}
            </div>
            <button type="button" onClick={saveAuthorizedSnapshot} disabled={!persistableSnapshot.persistence_allowed || snapshotSaving || snapshotStatus === 'NATIVE_SNAPSHOT_STORE_UNAVAILABLE' || snapshotStatus === 'CHECKING_SNAPSHOT_STORE'} className="w-full rounded border border-emerald-300/30 px-3 py-2 text-[10px] font-mono text-emerald-200 disabled:opacity-30">
              {snapshotSaving ? 'SAVING…' : 'SAVE AUTHORIZED SNAPSHOT TO ENCRYPTED SQLITE'}
            </button>
            <div className="text-[9px] text-slate-500">{snapshotStatus}. Saved snapshot data is not a full offline map: current USGS layers are coverage-index footprints, not DEM rasters or LiDAR point clouds; the basemap and rights-blocked layers are not stored.</div>
            <div className="text-[9px] text-amber-200/70">Snapshot exports are plaintext JSON; export only when needed and store securely. No upload occurs.</div>
            {savedSnapshots.length > 0 && <div className="space-y-1 border-t border-white/10 pt-2">
              <div className="text-[10px] font-mono text-slate-400">SAVED SNAPSHOTS · {savedSnapshots.length}</div>
              {savedSnapshots.map(snapshot => <div key={snapshot.snapshotId} className="flex items-center justify-between gap-2 rounded bg-black/20 px-2 py-1.5">
                <div className="min-w-0 text-[9px] text-slate-400">{snapshot.snapshotId} · {snapshot.featureCount.toLocaleString()} features · {snapshot.capturedAt}</div>
                <button type="button" onClick={() => restoreAuthorizedSnapshot(snapshot.snapshotId)} className="shrink-0 border border-white/15 px-2 py-1 text-[9px] font-mono text-slate-200">RESTORE</button>
                <button type="button" onClick={() => exportAuthorizedSnapshot(snapshot.snapshotId)} className="shrink-0 border border-white/15 px-2 py-1 text-[9px] font-mono text-slate-200">EXPORT</button>
              </div>)}
            </div>}
          </section>

          <section className="rounded-xl border border-white/10 bg-slate-900 p-3">
            <h2 className="mb-2 flex items-center gap-2 text-[10px] font-mono tracking-widest text-slate-300">
              <MapPinned className="h-3.5 w-3.5 text-yellow-300" /> ADDRESS LOOKUP
            </h2>
            <input
              value={addressSearch}
              onChange={(event) => setAddressSearch(event.target.value)}
              disabled={!layers.addresses}
              placeholder={layers.addresses ? 'Search loaded city addresses…' : 'Load City Base to enable search'}
              className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white outline-none placeholder:text-slate-600 focus:border-emerald-400/40 disabled:opacity-50"
            />
            {addressMatches.length > 0 && <div className="mt-2 max-h-48 space-y-1 overflow-y-auto">
              {addressMatches.map((feature, index) => (
                <button key={feature.id ?? feature.properties?.OBJECTID ?? index} onClick={() => setSelectedAddress(feature)} className="w-full rounded-md px-2 py-2 text-left text-[10px] text-slate-300 hover:bg-white/5">
                  <span className="block">{formatAddress(feature.properties)}</span>
                  <span className="mt-0.5 block font-mono text-[9px] text-slate-600">CITY SOURCE · ADDRESS POINT</span>
                </button>
              ))}
            </div>}
            {addressSearch.trim().length >= 2 && layers.addresses && addressMatches.length === 0 && <p className="mt-2 text-[10px] text-slate-500">No match in the loaded address points.</p>}
            {selectedAddress && <div className="mt-2 rounded-md border border-yellow-400/20 bg-yellow-400/5 p-2 text-[10px] text-yellow-100/80">
              <div className="font-mono text-[9px] text-yellow-300">SELECTED ADDRESS</div>
              <div className="mt-1">{formatAddress(selectedAddress.properties)}</div>
              <button onClick={() => setSelectedAddress(null)} className="mt-2 text-[9px] text-slate-400 hover:text-white">CLEAR SELECTION</button>
            </div>}
          </section>

          <section className="rounded-xl border border-emerald-400/20 bg-slate-900 p-3">
            <h2 className="mb-2 text-[10px] font-mono tracking-widest text-emerald-200">LEBANON TWIN WORKSPACE · CANONICAL SESSION SNAPSHOT</h2>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-black/20 p-2">
                <div className="text-lg font-semibold text-white">{twinWorkspace.geographic_snapshot.feature_count.toLocaleString()}</div>
                <div className="text-[9px] font-mono text-slate-500">LOADED FEATURES</div>
              </div>
              <div className="rounded-lg bg-black/20 p-2">
                <div className="text-lg font-semibold text-white">{twinWorkspace.geographic_snapshot.source_manifest.length.toLocaleString()}</div>
                <div className="text-[9px] font-mono text-slate-500">SOURCE LAYERS</div>
              </div>
              <div className="rounded-lg bg-black/20 p-2">
                <div className="text-sm font-semibold text-amber-300">{twinWorkspace.geographic_snapshot.quality.status}</div>
                <div className="text-[9px] font-mono text-slate-500">GEOGRAPHIC QA</div>
              </div>
              <div className="rounded-lg bg-black/20 p-2">
                <div className="text-sm font-semibold text-rose-300">{twinWorkspace.temporal_evidence.status}</div>
                <div className="text-[9px] font-mono text-slate-500">TEMPORAL FEED</div>
              </div>
            </div>
            <div className="mt-2 break-all text-[9px] font-mono text-slate-500">SNAPSHOT {twinWorkspace.geographic_snapshot.snapshot_id}</div>
            <div className="mt-2">
              <label className="block text-[9px] font-mono text-slate-400">LOCAL INCIDENT / CAPTURE SESSION
                <select value={selectedEvidenceIncident} onChange={event => setSelectedEvidenceIncident(event.target.value)} className="mt-1 w-full rounded border border-white/15 bg-slate-950 px-2 py-2 text-[10px] text-white">
                  <option value="">No incident selected</option>
                  {evidenceIncidents.map(item => <option key={item.incidentId} value={item.incidentId}>{item.incidentId} · {item.eventCount} indexed events</option>)}
                </select>
              </label>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-center text-[9px] font-mono">
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-white">{twinWorkspace.temporal_evidence.event_count ?? 0}</div><div className="text-slate-500">LOCAL SQLITE EVENTS</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-emerald-300">{twinWorkspace.temporal_evidence.lebanon_declared_event_count ?? 0}</div><div className="text-slate-500">LEBANON-DECLARED</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-amber-300">{twinWorkspace.temporal_evidence.unassigned_event_count ?? 0}</div><div className="text-slate-500">UNASSIGNED EVENTS</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-yellow-300">{unknownClockEvents}</div><div className="text-slate-500">UNKNOWN / NON-UTC CLOCKS</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-sky-300">{mappedGnssEvents.length}</div><div className="text-slate-500">MAPPED GNSS FIXES</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-amber-300">{mappedControlPointEvents.length}</div><div className="text-slate-500">MAPPED CONTROL POINTS</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-amber-300">{unassignedGnssEvents}</div><div className="text-slate-500">GNSS FIXES UNASSIGNED</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-rose-300">{declaredOutsideBoundaryEvents ?? '—'}</div><div className="text-slate-500">DECLARED OUTSIDE BOUNDARY</div></div>
              <div className="rounded bg-black/20 p-2"><div className="text-sm text-rose-300">{lowAccuracyGnssEvents}</div><div className="text-slate-500">GNSS ACCURACY OVER 1 KM</div></div>
            </div>
            <p className="mt-2 text-[9px] leading-relaxed text-slate-500">Encrypted native SQLite journal: {evidenceStatus} · rejected ledger events: {twinWorkspace.temporal_evidence.rejected_count ?? 0}. Incident-list counts are plaintext index metadata and remain unverified until selected; loaded event payloads are decrypted and their index fields are checked against the authenticated payload. Source integrity labels remain unchanged; row order is not hash-chained. Original capture/receipt times, clock domains, provenance and unknowns remain distinct. Events without an explicit Lebanon region declaration remain unassigned. Geographic snapshot is in-memory only; no operational eligibility.</p>
            <div className="mt-2 max-h-28 space-y-1 overflow-auto">
              {(twinWorkspace.temporal_evidence.events ?? []).slice(-5).reverse().map(event => <div key={event.event_id} className="rounded bg-black/20 px-2 py-1 text-[9px] font-mono text-slate-400">{event.event_kind || event.event_type} · {event.source_id || 'SOURCE UNKNOWN'} · {event.evidence_class}/{event.integrity_state} · {event.region_scope} / {event.region_assignment_method || 'UNDECLARED'} · {event.clock_domain}</div>)}
            </div>
            <button type="button" onClick={exportIncidentEvidence} disabled={!evidenceLedger} className="mt-2 w-full rounded border border-white/20 px-3 py-2 text-[10px] font-mono text-slate-200 disabled:opacity-30">EXPORT SELECTED INCIDENT EVIDENCE · PLAINTEXT JSON</button>
            <p className="text-[9px] text-amber-200/70">SQLite payloads are encrypted at rest. This optional export is plaintext; store it securely. No upload occurs.</p>
          </section>

          <section className="rounded-xl border border-white/10 bg-slate-900 p-3">
            <h2 className="mb-3 flex items-center gap-2 text-[10px] font-mono tracking-widest text-slate-300">
              <Layers3 className="h-3.5 w-3.5 text-emerald-400" /> SOURCE LAYERS
            </h2>
            <button onClick={loadCityBase} disabled={busy} className="mb-2 w-full rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2.5 text-left text-[10px] font-mono text-emerald-200 hover:bg-emerald-400/15 disabled:opacity-40">
              <Database className="mr-1 inline h-3.5 w-3.5" /> {loading === 'city-base' ? 'LOADING CITY BASE…' : 'LOAD CITY BASE'}
              <span className="mt-1 block pl-5 text-[9px] text-emerald-100/55">Boundary · roads · safe address points · zoning</span>
            </button>
            <button onClick={loadMicrosoftBuildings} disabled={busy} className="mb-2 w-full rounded-lg border border-orange-400/25 bg-orange-400/5 px-3 py-2.5 text-left text-[10px] font-mono text-orange-200 hover:bg-orange-400/10 disabled:opacity-40">
              <Building2 className="mr-1 inline h-3.5 w-3.5" /> {loading === 'microsoft' ? 'LOADING FOOTPRINTS…' : 'LOAD MICROSOFT FOOTPRINTS'}
              <span className="mt-1 block pl-5 text-[9px] text-orange-100/55">ODbL reference geometry · no height attributes</span>
            </button>
            <button onClick={loadOsmBuildings} disabled={busy} className="mb-2 w-full rounded-lg border border-cyan-400/25 bg-cyan-400/5 px-3 py-2.5 text-left text-[10px] font-mono text-cyan-200 hover:bg-cyan-400/10 disabled:opacity-40">
              <Building2 className="mr-1 inline h-3.5 w-3.5" /> {loading === 'osm' ? 'LOADING OSM…' : 'LOAD OSM FOOTPRINTS'}
              <span className="mt-1 block pl-5 text-[9px] text-cyan-100/55">ODbL reference geometry · unverified</span>
            </button>
            <button onClick={loadElevationCoverage} disabled={busy} className="w-full rounded-lg border border-yellow-400/25 bg-yellow-400/5 px-3 py-2.5 text-left text-[10px] font-mono text-yellow-200 hover:bg-yellow-400/10 disabled:opacity-40">
              <Mountain className="mr-1 inline h-3.5 w-3.5" /> {loading === 'elevation' ? 'CHECKING 3DEP…' : 'CHECK USGS 3DEP'}
              <span className="mt-1 block pl-5 text-[9px] text-yellow-100/55">Project index only · no raster/point-cloud download</span>
            </button>
          </section>

          <section className="rounded-xl border border-white/10 bg-slate-900 p-3">
            <h2 className="mb-2 text-[10px] font-mono tracking-widest text-slate-300">CANONICAL BUILDING REGISTRY · SESSION ONLY</h2>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-black/20 p-2">
                <div className="text-lg font-semibold text-white">{buildingRegistry.counts.accepted_records.toLocaleString()}</div>
                <div className="text-[9px] font-mono text-slate-500">SOURCE RECORDS</div>
              </div>
              <div className="rounded-lg bg-black/20 p-2">
                <div className="text-lg font-semibold text-amber-300">{buildingRegistry.counts.quarantined_records.toLocaleString()}</div>
                <div className="text-[9px] font-mono text-slate-500">QUARANTINED</div>
              </div>
              <div className="rounded-lg bg-black/20 p-2">
                <div className="text-lg font-semibold text-cyan-300">{buildingRegistry.counts.transient_authorized_records.toLocaleString()}</div>
                <div className="text-[9px] font-mono text-slate-500">USE-AUTHORIZED</div>
              </div>
              <div className="rounded-lg bg-black/20 p-2">
                <div className="text-lg font-semibold text-rose-300">{buildingRegistry.counts.rights_blocked_records.toLocaleString()}</div>
                <div className="text-[9px] font-mono text-slate-500">RIGHTS-BLOCKED</div>
              </div>
            </div>
            <p className="mt-2 text-[9px] leading-relaxed text-slate-500">Use authorization is evaluated separately for transient access, persistence, offline caching, derivatives, redistribution and commercial use. Source identities remain separate; no cross-provider building merges. Height, floors, occupancy, entrances and interiors remain unknown. No database writes or offline cache.</p>
          </section>

          <section className="rounded-xl border border-white/10 bg-slate-900 p-3">
            <h2 className="mb-2 text-[10px] font-mono tracking-widest text-slate-300">LOADED LAYER INVENTORY</h2>
            <LayerStatus label="Municipal boundary" data={layers.boundary} tone="text-emerald-300" />
            <LayerStatus label="Road centerlines" data={layers.roads} tone="text-sky-300" />
            <LayerStatus label="Address points (safe fields)" data={layers.addresses} tone="text-yellow-300" />
            <LayerStatus label="Zoning districts" data={layers.zoning} tone="text-violet-300" />
            <LayerStatus label="Microsoft footprints" data={layers.microsoftBuildings} tone="text-orange-300" />
            <LayerStatus label="OSM footprints" data={layers.osmBuildings} tone="text-cyan-300" />
            <LayerStatus label="3DEP LiDAR index" data={layers.lidar} tone="text-red-300" />
            <LayerStatus label="3DEP 1 m DEM index" data={layers.dem} tone="text-yellow-300" />
            {!hasAnyLayer && <p className="py-2 text-[10px] text-slate-500">No source layers loaded. Choose a source action above.</p>}
          </section>

          {selectedBuilding && <section className="rounded-xl border border-orange-400/20 bg-slate-900 p-3 text-[10px]">
            <h2 className="mb-2 text-[10px] font-mono tracking-widest text-orange-200">SELECTED BUILDING REFERENCE</h2>
            <div className="break-all font-mono text-slate-400">{selectedBuilding.properties?.source_id || selectedBuilding.id || 'Source ID unavailable'}</div>
            <div className="mt-2 text-slate-300">Source: {selectedBuilding.properties?.source || 'Not supplied'}</div>
            <div className="mt-1 text-slate-300">Type: {selectedBuilding.properties?.building_type || selectedBuilding.properties?.building || 'Not supplied'}</div>
            <div className="mt-1 text-slate-400">License: {selectedBuilding.properties?.license || 'Not supplied'} · State: {selectedBuilding.properties?.validation_state || 'UNVERIFIED'}</div>
            <div className="mt-1 text-slate-400">Height / floors / occupancy: unknown</div>
            <div className="mt-1 text-slate-500">Reference geometry only · not safety-validated</div>
            <button onClick={() => setSelectedBuilding(null)} className="mt-2 text-[9px] text-slate-400 hover:text-white">CLEAR SELECTION</button>
          </section>}

          <section className="rounded-xl border border-white/10 bg-slate-900 p-3">
            <h2 className="mb-2 text-[10px] font-mono tracking-widest text-slate-300">WIS INTEGRATION STATUS</h2>
            <div className="space-y-2 text-[10px]">
              <div className="flex justify-between gap-2"><span className="text-slate-400">Geographic source intake</span><span className="text-emerald-300">PREVIEW ONLY</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-400">Building identities / quality</span><span className="text-amber-300">PENDING QA</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-400">Terrain / 3D surfaces</span><span className="text-amber-300">INDEX ONLY</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-400">Verified point-cloud coverage</span><span className="text-red-300">NOT ESTABLISHED</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-400">Temporal history / replay</span><span className="text-slate-500">NOT CONNECTED</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-400">Sensors / incidents / prediction</span><span className="text-slate-500">NOT CONNECTED</span></div>
            </div>
          </section>

          <section className="rounded-xl border border-white/10 bg-slate-900 p-3 text-[10px] leading-relaxed text-slate-400">
            <div className="mb-2 flex items-center gap-2 text-slate-300"><ShieldAlert className="h-3.5 w-3.5 text-amber-300" /> EVIDENCE BOUNDARIES</div>
            <ul className="list-disc space-y-1 pl-4">
              <li>2D footprints do not establish building height, floors, occupancy, room layout, or structural safety.</li>
              <li>3DEP project-index polygons do not prove LAS tile coverage or building-height availability.</li>
              <li>Public City GIS access does not establish unrestricted reuse rights.</li>
              <li>All loaded records are transient browser preview only; no database writes occur.</li>
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}
