import React, { useEffect, useRef, useState } from 'react';
import useDeviceSensors from '@/hooks/useDeviceSensors';
import { getStableDeviceId, getDeviceIdentityStatus } from '@/lib/deviceIdentity';
import { base44 } from '@/api/base44Client';
import { getNativeSensorSnapshot, getNativeSensorCapabilities } from '@/lib/nativeSensors';
import { nativeEvidenceStore } from '@/lib/nativeEvidenceStore';
import { buildRemoteValidationMetrics, compareWgs84ControlPoint, isFreshGnssFix, normalizeGnssFix, toKnownPointEvidenceEvent, toPhysicalValidationEvidenceEvent } from '@/lib/physicalValidationJournal';
import { buildPhysicalValidationSample } from '@/lib/physicalValidationEvidence';
import {
  enqueuePhysicalValidationRecord,
  getPhysicalValidationQueueStatus,
  readPhysicalValidationQueue,
  syncPhysicalValidationQueue,
} from '@/lib/physicalValidationQueue';

const DURATION_MS = 60000;
const SAMPLE_MS = 250;

const makeId = (prefix = 'wr') =>
  globalThis.crypto?.randomUUID?.() ||
  prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2);

export default function PhysicalValidation() {
  const sensors = useDeviceSensors(true);
  const [deviceId] = useState(() => getStableDeviceId());
  const [identity, setIdentity] = useState(() => getDeviceIdentityStatus());
  const [run, setRun] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [samples, setSamples] = useState([]);
  const [marks, setMarks] = useState([]);
  const [knownPointName, setKnownPointName] = useState('');
  const [useCoordinateControlPoint, setUseCoordinateControlPoint] = useState(false);
  const [referenceLatitude, setReferenceLatitude] = useState('');
  const [referenceLongitude, setReferenceLongitude] = useState('');
  const [referenceAccuracy, setReferenceAccuracy] = useState('');
  const [referenceSource, setReferenceSource] = useState('');
  const [referenceDistance, setReferenceDistance] = useState('');
  const [observedDistance, setObservedDistance] = useState('');
  const [referenceBearing, setReferenceBearing] = useState('');
  const [observedBearing, setObservedBearing] = useState('');
  const [regionAssignment, setRegionAssignment] = useState('UNASSIGNED');
  const [includeLocation, setIncludeLocation] = useState(false);
  const [locationStatus, setLocationStatus] = useState('DISABLED');
  const [knownPointChecks, setKnownPointChecks] = useState(() => {
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem('waveradar:known-point-checks:v1') || '[]');
      return Array.isArray(saved) ? saved.filter(item => item && typeof item.checkId === 'string') : [];
    } catch { return []; }
  });
  const latestSensors = useRef(sensors);
  latestSensors.current = sensors;
  const [cameraState, setCameraState] = useState('NOT CHECKED');
  const [captureState, setCaptureState] = useState('READY');
  const [saveState, setSaveState] = useState('NOT SAVED');
  const [queueStatus, setQueueStatus] = useState(() => getPhysicalValidationQueueStatus());
  const [nativeSnapshot, setNativeSnapshot] = useState(null);
  const [nativeCapabilities, setNativeCapabilities] = useState(null);
  const [nativeJournalStatus, setNativeJournalStatus] = useState('CHECKING');
  const sessionIdRef = useRef(null);
  const sessionRegionIdRef = useRef(null);
  const locationFixRef = useRef(null);
  const locationWatchRef = useRef(null);
  const sampleSequenceRef = useRef(0);
  const start = useRef(0);
  const timer = useRef(null);
  const sampler = useRef(null);
  const data = useRef([]);
  const pendingValidationRecord = useRef(null);
  const savedCapture = useRef(false);

  const stopLocationWatch = () => {
    if (locationWatchRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(locationWatchRef.current);
    }
    locationWatchRef.current = null;
  };

  const startLocationWatch = () => {
    locationFixRef.current = null;
    if (!includeLocation) {
      setLocationStatus('DISABLED');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationStatus('GEOLOCATION_UNAVAILABLE');
      return;
    }
    setLocationStatus('REQUESTING_PERMISSION');
    locationWatchRef.current = navigator.geolocation.watchPosition(
      position => {
        const fix = normalizeGnssFix(position);
        if (!fix) {
          setLocationStatus('INVALID_GNSS_FIX');
          return;
        }
        locationFixRef.current = fix;
        setLocationStatus(`GNSS FIX · ±${fix.accuracy_m.toFixed(1)} m`);
      },
      error => {
        const status = error?.code === 1 ? 'PERMISSION_DENIED'
          : error?.code === 2 ? 'POSITION_UNAVAILABLE'
            : error?.code === 3 ? 'LOCATION_TIMEOUT' : 'LOCATION_ERROR';
        setLocationStatus(status);
        stopLocationWatch();
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );
  };

  const cameraSupported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  const refreshIdentity = () => setIdentity(getDeviceIdentityStatus());

  const checkCamera = async () => {
    if (!cameraSupported) {
      setCameraState('UNAVAILABLE');
      return;
    }
    setCameraState('CHECKING');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      const track = stream.getVideoTracks()[0];
      setCameraState(track ? 'READY' : 'NO VIDEO TRACK');
      stream.getTracks().forEach(t => t.stop());
    } catch (error) {
      setCameraState(
        error?.name === 'NotAllowedError'
          ? 'PERMISSION DENIED'
          : error?.name === 'NotFoundError'
            ? 'NO CAMERA'
            : 'BLOCKED / UNAVAILABLE'
      );
    }
  };

  const sampleInFlight = useRef(false);
  const evidenceWriteQueue = useRef(Promise.resolve());
  const appendEvidenceEvent = (event) => {
    const next = evidenceWriteQueue.current.catch(() => undefined)
      .then(() => nativeEvidenceStore.append([event]));
    evidenceWriteQueue.current = next.catch(() => undefined);
    return next;
  };

  const updateKnownPointLocalStorageStatus = (checkId, status) => {
    try {
      const stored = JSON.parse(localStorage.getItem('waveradar:known-point-checks:v1') || '[]');
      const next = Array.isArray(stored)
        ? stored.map(item => item?.checkId === checkId
          ? { ...item, spatialPayloadStoredInEncryptedJournal: status }
          : item)
        : [];
      localStorage.setItem('waveradar:known-point-checks:v1', JSON.stringify(next));
    } catch (error) {
      console.warn('[WaveRadar] known-point local status update failed', error);
    }
  };

  const takeSample = async () => {
    // Native bridge calls can take longer than the 250 ms sample interval.
    // Never allow overlapping reads to reorder or inflate the capture.
    if (sampleInFlight.current) return;
    sampleInFlight.current = true;
    try {
      const native = await getNativeSensorSnapshot();
      const now = Date.now();
      if (native) setNativeSnapshot(native);
      if (includeLocation && locationFixRef.current && !isFreshGnssFix(locationFixRef.current, now)) {
        setLocationStatus('GNSS FIX STALE · WAITING FOR FRESH POSITION');
      }
      const sample = {
        ...buildPhysicalValidationSample({
          elapsedMs: now - start.current,
          capturedAt: new Date(now).toISOString(),
          deviceId,
          heading: latestSensors.current.heading,
          moving: latestSensors.current.isMoving,
          motion: latestSensors.current.motion,
          nativeSnapshot: native,
        }),
        ...(includeLocation && isFreshGnssFix(locationFixRef.current, now)
          ? { location: { ...locationFixRef.current } } : {}),
      };
      data.current = [...data.current, sample];
      setSamples([...data.current]);
      sampleSequenceRef.current += 1;
      const journalEvent = toPhysicalValidationEvidenceEvent({
        sample,
        deviceId,
        sessionId: sessionIdRef.current,
        sequence: sampleSequenceRef.current,
        receivedAt: Date.now(),
        regionId: sessionRegionIdRef.current,
      });
      try {
        const persisted = await appendEvidenceEvent(journalEvent);
        if (!persisted.available) setNativeJournalStatus('NATIVE SQLITE UNAVAILABLE · BROWSER ONLY');
        else if ((persisted.collisions?.length ?? 0) > 0 || (persisted.invalidIndexes?.length ?? 0) > 0) {
          setNativeJournalStatus('LOCAL JOURNAL CONFLICT · REVIEW REQUIRED');
        } else if ((persisted.inserted ?? 0) === 0 && (persisted.duplicates ?? 0) === 0) {
          setNativeJournalStatus('LOCAL JOURNAL WRITE UNCONFIRMED');
        } else {
          setNativeJournalStatus('LOCAL SQLITE · ' + sampleSequenceRef.current + ' SAMPLE(S) COMMITTED');
        }
      } catch (journalError) {
        console.warn('[WaveRadar] native evidence journal write failed', journalError);
        setNativeJournalStatus('LOCAL JOURNAL WRITE FAILED · EXPORT REQUIRED');
      }
    } catch (error) {
      console.warn('[WaveRadar] sensor sample skipped', error);
    } finally {
      sampleInFlight.current = false;
    }
  };

  const stop = (completed = false) => {
    stopLocationWatch();
    clearInterval(timer.current);
    clearInterval(sampler.current);
    timer.current = null;
    sampler.current = null;
    setRun(false);
    setCaptureState(completed ? 'COMPLETE' : 'STOPPED');
  };

  const begin = () => {
    sessionIdRef.current = makeId('validation');
    sessionRegionIdRef.current = regionAssignment === 'LEBANON_OPERATOR_DECLARED' ? 'lebanon-mo-us' : null;
    sampleSequenceRef.current = 0;
    startLocationWatch();
    data.current = [];
    pendingValidationRecord.current = null;
    savedCapture.current = false;
    setSamples([]);
    setMarks([]);
    setSaveState('NOT SAVED');
    start.current = Date.now();
    setElapsed(0);
    setCaptureState('RUNNING');
    setRun(true);
    void takeSample();

    sampler.current = setInterval(() => { void takeSample(); }, SAMPLE_MS);
    timer.current = setInterval(() => {
      const e = Date.now() - start.current;
      setElapsed(Math.min(DURATION_MS, e));
      if (e >= DURATION_MS) stop(true);
    }, 100);
  };

  const mark = (label) => {
    if (!run) return;
    const marker = {
      markerId: makeId('gt'),
      label,
      t: Date.now() - start.current,
      at: new Date().toISOString(),
      deviceId,
      evidenceClass: 'GROUND_TRUTH_OPERATOR_MARKER',
    };
    setMarks(v => [...v, marker]);
  };

  const recordKnownPointCheck = () => {
    const recordedAt = new Date().toISOString();
    let check;
    if (useCoordinateControlPoint) {
      if (!includeLocation || referenceLatitude === '' || referenceLongitude === '' || !referenceSource.trim()) {
        setLocationStatus('CONTROL POINT CHECK BLOCKED · GNSS + REFERENCE SOURCE REQUIRED');
        return;
      }
      const comparison = compareWgs84ControlPoint({
        referenceLatitude: Number(referenceLatitude),
        referenceLongitude: Number(referenceLongitude),
        referenceAccuracyMeters: referenceAccuracy === '' ? null : Number(referenceAccuracy),
        referenceSource,
        observedFix: locationFixRef.current,
        now: Date.now(),
      });
      if (!comparison) {
        setLocationStatus('CONTROL POINT CHECK BLOCKED · INVALID REFERENCE OR STALE GNSS FIX');
        return;
      }
      check = {
        checkId: makeId('known-point'),
        referenceName: knownPointName.trim(),
        ...comparison,
        location: { ...locationFixRef.current },
        deviceId,
        recordedAt,
        evidenceClass: 'OPERATOR_ENTERED_KNOWN_POINT_COMPARISON',
        calibrationStatus: 'UNVERIFIED_REVIEW_REQUIRED',
      };
    } else {
      const refDistance = Number(referenceDistance);
      const obsDistance = Number(observedDistance);
      const refBearing = Number(referenceBearing);
      const obsBearing = Number(observedBearing);
      if (!knownPointName.trim() || referenceDistance === '' || observedDistance === '' || referenceBearing === '' || observedBearing === '') return;
      if (![refDistance, obsDistance, refBearing, obsBearing].every(Number.isFinite) || refDistance < 0 || obsDistance < 0 || refBearing < 0 || refBearing > 360 || obsBearing < 0 || obsBearing > 360) return;
      const rawBearingError = Math.abs(((obsBearing - refBearing + 540) % 360) - 180);
      check = {
        checkId: makeId('known-point'),
        referenceName: knownPointName.trim(),
        referenceDistanceMeters: refDistance,
        observedDistanceMeters: obsDistance,
        absoluteDistanceErrorMeters: Math.abs(obsDistance - refDistance),
        referenceBearingDegrees: ((refBearing % 360) + 360) % 360,
        observedBearingDegrees: ((obsBearing % 360) + 360) % 360,
        absoluteBearingErrorDegrees: rawBearingError,
        deviceId,
        recordedAt,
        evidenceClass: 'OPERATOR_ENTERED_KNOWN_POINT_COMPARISON',
        calibrationStatus: 'UNVERIFIED_REVIEW_REQUIRED',
        note: 'Errors compare operator-entered reference and observed values; they do not independently prove sensor accuracy.',
      };
    }
    setKnownPointChecks(previous => {
      const next = [...previous, check].slice(-100);
      const localSafeChecks = next.map(item => {
        const { location, referenceCoordinates, observedCoordinates, ...summary } = item;
        return location || referenceCoordinates || observedCoordinates
          ? { ...summary, spatialPayloadStoredInEncryptedJournal: 'WRITE_PENDING' }
          : summary;
      });
      try { localStorage.setItem('waveradar:known-point-checks:v1', JSON.stringify(localSafeChecks)); } catch (error) { console.warn('[WaveRadar] known-point local save failed', error); }
      return next;
    });
    if (!run) {
      sessionIdRef.current = makeId('validation');
      sessionRegionIdRef.current = regionAssignment === 'LEBANON_OPERATOR_DECLARED' ? 'lebanon-mo-us' : null;
      sampleSequenceRef.current = 0;
    }
    sampleSequenceRef.current += 1;
    const journalEvent = toKnownPointEvidenceEvent({
      check,
      deviceId,
      sessionId: sessionIdRef.current,
      sequence: sampleSequenceRef.current,
      receivedAt: Date.now(),
      regionId: sessionRegionIdRef.current,
    });
    void appendEvidenceEvent(journalEvent).then((persisted) => {
      if (!persisted.available) {
        updateKnownPointLocalStorageStatus(check.checkId, 'NOT_COMMITTED');
        setNativeJournalStatus('NATIVE SQLITE UNAVAILABLE · EXPORT REQUIRED');
      }
      else if ((persisted.collisions?.length ?? 0) > 0 || (persisted.invalidIndexes?.length ?? 0) > 0) {
        updateKnownPointLocalStorageStatus(check.checkId, 'CONFLICT');
        setNativeJournalStatus('LOCAL JOURNAL CONFLICT · REVIEW REQUIRED');
      } else if ((persisted.inserted ?? 0) === 0 && (persisted.duplicates ?? 0) === 0) {
        updateKnownPointLocalStorageStatus(check.checkId, 'WRITE_UNCONFIRMED');
        setNativeJournalStatus('LOCAL JOURNAL WRITE UNCONFIRMED');
      } else {
        updateKnownPointLocalStorageStatus(check.checkId, 'COMMITTED');
        setNativeJournalStatus('KNOWN-POINT COMPARISON COMMITTED TO LOCAL SQLITE');
      }
    }).catch(() => {
      updateKnownPointLocalStorageStatus(check.checkId, 'WRITE_FAILED');
      setNativeJournalStatus('KNOWN-POINT JOURNAL WRITE FAILED · EXPORT REQUIRED');
    });
  };

  const saveValidation = async () => {
    if (!elapsed || !deviceId || savedCapture.current) {
      if (savedCapture.current) setSaveState('SAVED');
      return;
    }
    setSaveState('SAVING');

    try {
      if (!pendingValidationRecord.current) {
        const headingSamples = data.current.filter(v => v.heading != null && Number.isFinite(Number(v.heading))).length;
        const motionSamples = data.current.filter(v => v.evidenceByField?.motionAxes?.evidenceClass === EVIDENCE_CLASS.MEASURED).length;
        const quality = Math.max(
          0,
          Math.min(1, (Math.min(data.current.length, 200) / 200) * 0.5 +
            (headingSamples > 0 ? 0.25 : 0) +
            (motionSamples > 0 ? 0.25 : 0))
        );

        const sessionPayload = {
          session_id: sessionIdRef.current || makeId('validation'),
          started_at: new Date(start.current).toISOString(),
          ended_at: new Date(start.current + elapsed).toISOString(),
          status: elapsed >= DURATION_MS ? 'COMPLETE' : 'STOPPED',
          frames: data.current.length,
          targets: marks.length + knownPointChecks.length,
          quality,
          notes: 'WaveRadar physical validation; capture completeness and operator annotations only. Spatial accuracy remains unverified.',
        };

        const validationPayload = {
          sensor_id: deviceId,
          sensor_type: 'PHONE_IMU_ORIENTATION',
          observed_at: new Date().toISOString(),
          quality_score: quality,
          freshness_score: elapsed > 0 ? 1 : 0,
          agreement_score: 0,
          repeatability_score: 0,
          calibration_status: 'UNVERIFIED',
          sample_count: data.current.length,
          metrics_json: JSON.stringify(buildRemoteValidationMetrics({
            durationMs: elapsed,
            qualityMeaning: 'CAPTURE_COMPLETENESS_ONLY_NOT_ACCURACY',
            headingSamples,
            motionSamples,
            cameraState,
            operatorMarkers: marks.length,
            knownPointCheckCount: knownPointChecks.length,
          })),
          limitations_json: JSON.stringify([
            'Phone/browser sensors are device-dependent.',
            'No through-wall measurement is claimed by this validation run.',
            'Calibration and physical accuracy remain unverified until an independent surveyed reference is authenticated and reviewed.',
            'Computed motion magnitude and jerk are DERIVED; moving/still is INFERRED.',
          ]),
          method_version: 'waveradar-physical-validation-v4',
        };

        pendingValidationRecord.current = {
          queueId: sessionPayload.session_id,
          sessionPayload,
          validationPayload,
          queuedAt: new Date().toISOString(),
          schemaVersion: 2,
          sessionState: 'pending',
          validationState: 'pending',
          sessionSaved: false,
          validationSaved: false,
        };
      }

      // Write-ahead queue persistence must succeed before any remote write.
      const queued = enqueuePhysicalValidationRecord(pendingValidationRecord.current);
      if (!queued.ok) {
        const status = getPhysicalValidationQueueStatus();
        setQueueStatus(status);
        setSaveState(queued.error === 'STORAGE_FULL'
          ? 'SAVE BLOCKED · LOCAL STORAGE FULL'
          : 'SAVE BLOCKED · QUEUE STORAGE UNAVAILABLE');
        return;
      }

      const result = await syncPhysicalValidationQueue({
        online: typeof navigator !== 'undefined' && navigator.onLine,
        createSession: payload => base44.entities.ScanSession.create(payload),
        createValidation: payload => base44.entities.SensorValidation.create(payload),
      });
      const status = getPhysicalValidationQueueStatus();
      setQueueStatus(status);
      const latestQueue = readPhysicalValidationQueue();
      const ownRecordPending = !latestQueue.ok ||
        latestQueue.queue.some(item => item?.queueId === pendingValidationRecord.current.queueId ||
          item?.sessionPayload?.session_id === pendingValidationRecord.current.queueId);

      if (!result.ok || result.checkpointFailed) {
        setSaveState('QUEUED · CHECKPOINT / STORAGE REVIEW');
      } else if (ownRecordPending && result.ambiguousCount > 0) {
        setSaveState('QUEUED · REVIEW REQUIRED');
      } else if (ownRecordPending && !(typeof navigator !== 'undefined' && navigator.onLine)) {
        setSaveState('QUEUED OFFLINE');
      } else if (ownRecordPending) {
        setSaveState('QUEUED · SYNC PENDING');
      } else {
        savedCapture.current = true;
        setSaveState(status.ok && status.pendingCount > 0
          ? 'SAVED · OTHER RECORDS NEED REVIEW'
          : 'SAVED');
      }
    } catch (error) {
      console.error('[WaveRadar] validation save preparation failed', error);
      setQueueStatus(getPhysicalValidationQueueStatus());
      setSaveState('SAVE FAILED · RECORD RETAINED IF QUEUED');
    }
  };

  useEffect(() => {
    let flushInFlight = false;

    const refreshQueueStatus = () => setQueueStatus(getPhysicalValidationQueueStatus());
    const flushQueue = async () => {
      if (flushInFlight) return;
      refreshQueueStatus();
      if (!navigator.onLine) return;
      flushInFlight = true;
      try {
        const result = await syncPhysicalValidationQueue({
          online: true,
          createSession: payload => base44.entities.ScanSession.create(payload),
          createValidation: payload => base44.entities.SensorValidation.create(payload),
        });
        const status = getPhysicalValidationQueueStatus();
        setQueueStatus(status);
        if (!result.ok || result.checkpointFailed) {
          setSaveState(previous => previous === 'NOT SAVED' ? 'QUEUE CHECKPOINT NEEDS REVIEW' : previous);
        } else if (status.ok && status.ambiguousCount > 0) {
          setSaveState(previous => previous === 'NOT SAVED' ? 'QUEUE REVIEW REQUIRED' : previous);
        } else if (status.ok && status.pendingCount === 0) {
          setSaveState(previous => previous.startsWith('QUEUED') ? 'SYNCED' : previous);
        }
      } catch (error) {
        console.warn('[WaveRadar] queued validation sync failed', error);
        refreshQueueStatus();
      } finally {
        flushInFlight = false;
      }
    };

    refreshQueueStatus();
    void flushQueue();
    window.addEventListener('online', flushQueue);
    const retry = window.setInterval(flushQueue, 30000);
    return () => {
      window.removeEventListener('online', flushQueue);
      window.clearInterval(retry);
    };
  }, []);

  const exportPendingQueue = () => {
    const loaded = readPhysicalValidationQueue();
    setQueueStatus(loaded.ok ? getPhysicalValidationQueueStatus() : loaded);
    if (!loaded.ok) {
      setSaveState('QUEUE EXPORT FAILED · STORAGE UNAVAILABLE');
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify({
      schema: 'waveradar-physical-validation-queue-v2',
      exportedAt: new Date().toISOString(),
      records: loaded.queue,
      note: 'Ambiguous records are intentionally not retried automatically; reconcile against server records before any manual retry.',
    }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'waveradar-pending-validation-queue.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportData = () => {
    const payload = {
      schema: 'cmvisual-physical-validation-v2',
      deviceId,
      identity,
      durationMs: elapsed,
      completed60s: elapsed >= DURATION_MS,
      captureState,
      cameraState,
      sensorState: {
        hasSensors: sensors.hasSensors,
        needsPermission: sensors.needsPermission,
        denied: sensors.denied,
      },
      samples: data.current,
      groundTruthMarkers: marks,
      groundTruthMarkerStatus: 'OPERATOR_DECLARED_NOT_INDEPENDENTLY_VERIFIED',
      knownPointChecks,
      locationCaptureIncluded: includeLocation,
      exportSecurity: 'PLAINTEXT_JSON_EXPORT; precise GNSS coordinates are included only if opt-in location capture was enabled. Store securely.',
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'waveradar-physical-validation.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  useEffect(() => {
    void checkCamera();
    void getNativeSensorCapabilities().then(setNativeCapabilities);
    void nativeEvidenceStore.status().then(status => {
      setNativeJournalStatus(status.available
        ? `LOCAL SQLITE READY · ${status.eventCount ?? 0} STORED EVENT(S)`
        : 'NATIVE SQLITE UNAVAILABLE · BROWSER ONLY');
    }).catch(() => setNativeJournalStatus('NATIVE JOURNAL STATUS UNKNOWN'));

  return () => {
      if (locationWatchRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(locationWatchRef.current);
      }
      locationWatchRef.current = null;
      clearInterval(timer.current);
      clearInterval(sampler.current);
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4">
      <div className="max-w-3xl mx-auto space-y-4">
        <header className="rounded-xl border border-white/10 bg-slate-900 p-4">
          <div className="text-xs tracking-widest text-emerald-300">WAVERADAR · PHYSICAL VALIDATION</div>
          <h1 className="text-xl font-semibold mt-2">Real-device validation</h1>
          <p className="text-xs text-slate-400 mt-1">
            Measured sensor data, camera capability, and operator ground truth remain separate.
          </p>
        </header>

        <section className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
            <b className="text-xs">LOCAL INSTALLATION KEY</b>
            <div className="font-mono text-xs text-emerald-300 mt-2 break-all">{deviceId || 'NOT INITIALIZED'}</div>
            <div className="text-[10px] text-slate-500 mt-1">Browser/app installation key only; not a hardware ID or device enrollment.</div>
            <div className="text-[10px] text-slate-500 mt-2">
              STORAGE: local {identity.localStorage ? 'OK' : 'NO'} · session {identity.sessionStorage ? 'OK' : 'NO'} · cookie {identity.cookie ? 'OK' : 'NO'}
            </div>
            <button onClick={refreshIdentity} className="mt-2 border border-white/15 px-3 py-2 text-xs">
              VERIFY ID
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
            <b className="text-xs">CAPABILITIES</b>
            <div className="font-mono text-xs mt-2">MOTION: {sensors.hasSensors || nativeCapabilities?.androidSensorManager ? 'AVAILABLE' : 'NOT DETECTED'}</div>
            <div className="font-mono text-xs mt-1">NATIVE: {nativeCapabilities?.nativeBridgeVersion || 'WEB FALLBACK'}</div>
            {nativeCapabilities && <div className="font-mono text-[10px] text-slate-500 mt-1">SENSORS: {nativeCapabilities.sensorCount ?? 0} · WIFI RTT: {nativeCapabilities.androidWifiRtt ? 'YES' : 'NO'} · UWB: {nativeCapabilities.uwb ? 'YES' : 'NO'}</div>}
            <div className="font-mono text-xs mt-1">CAMERA: {cameraState}</div>
            {sensors.denied && <div className="font-mono text-xs text-red-300 mt-1">SENSOR PERMISSION DENIED</div>}
            <div className="flex flex-wrap gap-2 mt-2">
              <button onClick={checkCamera} className="border border-white/15 px-3 py-2 text-xs">CHECK CAMERA</button>
              {sensors.needsPermission && (
                <button onClick={sensors.requestPermission} className="border border-emerald-400/40 px-3 py-2 text-xs">ENABLE SENSORS</button>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-amber-400/25 bg-slate-900 p-4 space-y-3">
          <div>
            <b className="text-xs text-amber-200">KNOWN-POINT ACCURACY CHECK</b>
            <p className="text-[11px] text-slate-400 mt-1">Use a physical landmark with a known distance and bearing. Enter the reference and observed values; WaveRadar calculates the difference and saves the evidence. This does not pass calibration automatically.</p>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-slate-300">
            <input type="checkbox" checked={useCoordinateControlPoint} onChange={event => setUseCoordinateControlPoint(event.target.checked)} />
            Compare against an operator-supplied WGS84 control point
          </label>
          <div className="grid sm:grid-cols-2 gap-2">
            <label className="text-[11px] text-slate-300">Reference / landmark name
              <input value={knownPointName} onChange={e => setKnownPointName(e.target.value)} placeholder="e.g. surveyed control point A" className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white" />
            </label>
            {useCoordinateControlPoint ? <>
              <label className="text-[11px] text-slate-300">Reference latitude (WGS84)
                <input type="number" min="-90" max="90" step="0.0000001" value={referenceLatitude} onChange={e => setReferenceLatitude(e.target.value)} placeholder="37.6800000" className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white" />
              </label>
              <label className="text-[11px] text-slate-300">Reference longitude (WGS84)
                <input type="number" min="-180" max="180" step="0.0000001" value={referenceLongitude} onChange={e => setReferenceLongitude(e.target.value)} placeholder="-92.6600000" className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white" />
              </label>
              <label className="text-[11px] text-slate-300">Reference horizontal accuracy (m, optional)
                <input type="number" min="0" step="0.01" value={referenceAccuracy} onChange={e => setReferenceAccuracy(e.target.value)} placeholder="Leave blank if unknown" className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white" />
              </label>
              <label className="text-[11px] text-slate-300">Reference source / survey ID
                <input value={referenceSource} onChange={e => setReferenceSource(e.target.value)} placeholder="Survey record, control point ID, source" className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white" />
              </label>
            </> : <>
              <label className="text-[11px] text-slate-300">Known distance (meters)
                <input type="number" min="0" step="0.01" value={referenceDistance} onChange={e => setReferenceDistance(e.target.value)} placeholder="Reference value" className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white" />
              </label>
              <label className="text-[11px] text-slate-300">Observed distance (meters)
                <input type="number" min="0" step="0.01" value={observedDistance} onChange={e => setObservedDistance(e.target.value)} placeholder="Measured / observed value" className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white" />
              </label>
              <label className="text-[11px] text-slate-300">Known bearing (degrees)
                <input type="number" min="0" max="360" step="0.1" value={referenceBearing} onChange={e => setReferenceBearing(e.target.value)} placeholder="0–360" className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white" />
              </label>
              <label className="text-[11px] text-slate-300">Observed bearing (degrees)
                <input type="number" min="0" max="360" step="0.1" value={observedBearing} onChange={e => setObservedBearing(e.target.value)} placeholder="0–360" className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white" />
              </label>
            </>}
          </div>
          {useCoordinateControlPoint && <p className="text-[10px] text-amber-200/70">Requires opt-in GNSS capture and a fresh fix. Reference coordinates/source are operator-supplied and remain unverified until independently authenticated. Coordinates are stored only in encrypted local SQLite; remote validation summaries exclude them.</p>}
          <button onClick={recordKnownPointCheck} disabled={!knownPointName.trim() || (useCoordinateControlPoint
            ? (!includeLocation || referenceLatitude === '' || referenceLongitude === '' || !referenceSource.trim()
              || ![Number(referenceLatitude), Number(referenceLongitude)].every(Number.isFinite)
              || Number(referenceLatitude) < -90 || Number(referenceLatitude) > 90
              || Number(referenceLongitude) < -180 || Number(referenceLongitude) > 180
              || (referenceAccuracy !== '' && (!Number.isFinite(Number(referenceAccuracy)) || Number(referenceAccuracy) < 0))
              || !isFreshGnssFix(locationFixRef.current))
            : ([referenceDistance, observedDistance, referenceBearing, observedBearing].some(value => value === '')
              || ![Number(referenceDistance), Number(observedDistance), Number(referenceBearing), Number(observedBearing)].every(Number.isFinite)
              || Number(referenceDistance) < 0 || Number(observedDistance) < 0))}
            className="border border-amber-300/40 px-3 py-2 text-xs disabled:opacity-30">CALCULATE & RECORD CHECK</button>
          {knownPointChecks.length > 0 && <div className="space-y-2">
            <div className="text-xs text-emerald-200">{knownPointChecks.length} known-point comparison(s) recorded · calibration remains unverified</div>
            {knownPointChecks.slice(-3).reverse().map(check => <div key={check.checkId} className="rounded border border-white/10 p-2 text-xs" >
              <div className="font-semibold">{check.referenceName}</div>
              {check.horizontalErrorMeters != null
                ? <div className="font-mono text-slate-300 mt-1">Horizontal residual: {check.horizontalErrorMeters.toFixed(2)} m · GNSS uncertainty: ±{check.observedAccuracyMeters.toFixed(1)} m</div>
                : <div className="font-mono text-slate-300 mt-1">Distance error: {check.absoluteDistanceErrorMeters.toFixed(2)} m · Bearing error: {check.absoluteBearingErrorDegrees.toFixed(1)}°</div>}
              {check.referenceSource && <div className="text-[10px] text-slate-500 mt-1">REFERENCE: {check.referenceSource}</div>}
              <div className="text-[10px] text-amber-200 mt-1">RECORDED · REVIEW REQUIRED · NOT A PASS</div>
            </div>)}
          </div>}
        </section>

        <section className="rounded-xl border border-white/10 bg-slate-900 p-4 space-y-2">
          <label className="flex items-center gap-2 text-[11px] text-slate-300">
            <input type="checkbox" checked={includeLocation} disabled={run} onChange={event => setIncludeLocation(event.target.checked)} />
            Include device GNSS location in this capture (opt-in)
          </label>
          <p className="text-[10px] text-slate-500">Off by default. When enabled, the app requests location permission and stores coordinates, accuracy, and timestamp in the encrypted local SQLite journal. GNSS is not indoor or room-scale ground truth.</p>
          <div className="font-mono text-[10px] text-slate-400">LOCATION: {locationStatus}</div>
          <label className="block text-[11px] text-slate-300">Capture region context
            <select value={regionAssignment} disabled={run} onChange={event => setRegionAssignment(event.target.value)} className="block w-full mt-1 rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white disabled:opacity-50">
              <option value="UNASSIGNED">Unassigned — no region assertion</option>
              <option value="LEBANON_OPERATOR_DECLARED">Lebanon, Missouri — operator-declared</option>
            </select>
          </label>
          <p className="text-[10px] text-slate-500">This is an operator context declaration, not GPS verification or proof of device location. The choice is fixed for each capture session; it defaults to unassigned.</p>
        </section>

        <section className="rounded-xl border border-white/10 bg-slate-900 p-4">
          <div className="flex justify-between">
            <b className="text-xs">60-SECOND CAPTURE</b>
            <span className="font-mono text-xs">{(elapsed / 1000).toFixed(1)} / 60.0s</span>
          </div>
          <div className="h-2 bg-white/10 rounded mt-3">
            <div className="h-full bg-emerald-400" style={{ width: Math.min(100, elapsed / DURATION_MS * 100) + '%' }} />
          </div>

          <div className="flex flex-wrap gap-2 mt-3">
            {!run
              ? <button onClick={begin} className="border border-emerald-400/40 px-3 py-2 text-xs">START TEST</button>
              : <button onClick={() => stop(false)} className="border border-red-400/40 px-3 py-2 text-xs">STOP</button>}
            <button disabled={!run} onClick={() => mark('VISIBLE REFERENCE')} className="border border-amber-400/40 px-3 py-2 text-xs disabled:opacity-30">MARK REFERENCE</button>
            <button disabled={!run} onClick={() => mark('OBSTACLE REFERENCE')} className="border border-amber-400/40 px-3 py-2 text-xs disabled:opacity-30">MARK OBSTACLE EVENT</button>
            <button disabled={!elapsed || saveState === 'SAVING'} onClick={saveValidation} className="border border-emerald-400/40 px-3 py-2 text-xs disabled:opacity-30">SAVE VALIDATION</button>
            <button disabled={!elapsed && !knownPointChecks.length} onClick={exportData} className="border border-white/15 px-3 py-2 text-xs disabled:opacity-30">EXPORT JSON</button>
            <p className="text-[10px] text-amber-200/70">Export is plaintext and may contain precise GNSS coordinates if location capture was enabled. No export occurs automatically.</p>
          </div>

          <div className="font-mono text-xs mt-3">
            {samples.length} sensor samples · {marks.length} operator markers · HEADING {sensors.heading ?? '—'}° · {sensors.isMoving ? 'MOVING' : 'STILL'}
            {nativeSnapshot?.lastSensorAt && <span> · NATIVE SENSOR LIVE</span>}
          </div>
          <div className="font-mono text-[10px] text-slate-500 mt-2">
            Operator markers are timestamped annotations, not measured coordinates. Record reference distances/orientations separately.
          </div>
          <div className="font-mono text-[10px] text-slate-500 mt-2">
            CAPTURE: {captureState} · STORAGE: {saveState}
          </div>
          <div className="font-mono text-[10px] text-slate-300 mt-2">
            NATIVE EVIDENCE JOURNAL: {nativeJournalStatus}
          </div>
          <div className="font-mono text-[10px] text-slate-400 mt-2">
            OFFLINE QUEUE: {queueStatus.ok ? `${queueStatus.pendingCount} pending · ${queueStatus.ambiguousCount} require review` : `UNAVAILABLE · ${queueStatus.error}`}
          </div>
          {queueStatus.ok && queueStatus.pendingCount > 0 && (
            <div className="mt-2 space-y-2">
              {queueStatus.ambiguousCount > 0 && <div className="text-[10px] text-amber-200">Some remote write outcomes are ambiguous. They are retained and will not be retried automatically to avoid duplicate evidence.</div>}
              <button onClick={exportPendingQueue} className="border border-amber-300/30 px-3 py-2 text-xs">EXPORT PENDING QUEUE</button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}