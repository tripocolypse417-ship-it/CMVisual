import { useEffect } from 'react';
import useSensorBridge from './useSensorBridge';
import { finiteSensorNumber, hasPolarMeasurement } from '../lib/sensorNumbers';

// Detection source is strictly real sensor data.
// This hook intentionally does not synthesize, drift, spawn, or extrapolate
// targets when no physical sensor bridge is providing measurements.
// Camera-derived detections are handled separately by the camera detectors.

export default function useDetectionEngine(setDetections, { isScanning, sensorBridge }) {
  const fallbackBridge = useSensorBridge(!sensorBridge && isScanning);
  const { connected, lastFrame } = sensorBridge || fallbackBridge;

  useEffect(() => {
    if (!isScanning) {
      setDetections([]);
      return;
    }

    // A connected sensor bridge is the only source for this detection stream.
    // An empty frame is meaningful: it means there is currently no detected
    // target from that sensor, not that a target should be fabricated.
    if (!connected) {
      setDetections([]);
      return;
    }

    const frameAgeMs = finiteSensorNumber(lastFrame?.receivedAt) !== null ? performance.now() - lastFrame.receivedAt : Infinity;
    const sourceDetections = frameAgeMs >= 0 && frameAgeMs <= 1500 && Array.isArray(lastFrame?.detections)
      ? lastFrame.detections
      : [];

    setDetections(sourceDetections.filter(hasPolarMeasurement).map((d, i) => ({
      id: d.id ?? `hw-${i}`,
      type: d.type || 'unknown',
      angle: d.angle != null && finiteSensorNumber(d.angle) !== null ? Number(d.angle) : null,
      distance: finiteSensorNumber(d.distance) !== null ? Number(d.distance) : null,
      intensity: finiteSensorNumber(d.intensity) === null ? null : Math.max(0, Math.min(100, Number(d.intensity))),
      moving: typeof d.moving === 'boolean' ? d.moving : null,
      speed: d.speed != null && finiteSensorNumber(d.speed) !== null ? Number(d.speed) : null,
      height: finiteSensorNumber(d.height) !== null ? Number(d.height) : null,
      confidence: finiteSensorNumber(d.confidence) !== null ? Math.max(0, Math.min(1, Number(d.confidence))) : null,
      snrDb: finiteSensorNumber(d.snrDb) !== null ? Number(d.snrDb) : null,
      signalQuality: finiteSensorNumber(d.signalQuality) !== null ? Math.max(0, Math.min(100, Number(d.signalQuality))) : null,
      uncertaintyM: finiteSensorNumber(d.uncertaintyM) !== null ? Math.max(0, Number(d.uncertaintyM)) : null,
      bearingUncertaintyDeg: finiteSensorNumber(d.bearingUncertaintyDeg) !== null ? Math.max(0, Number(d.bearingUncertaintyDeg)) : null,
      heightUncertaintyM: finiteSensorNumber(d.heightUncertaintyM) !== null ? Math.max(0, Number(d.heightUncertaintyM)) : null,
      source: d.source || lastFrame?.source || lastFrame?.technology || 'external-sensor',
      provenance: d.provenance || { source: d.source || lastFrame?.source || lastFrame?.technology || 'external-sensor', frameSequence: lastFrame?.sequence ?? null },
      measuredAt: d.measuredAt ?? lastFrame?.timestamp ?? null,
      frameReceivedAt: lastFrame?.receivedAt ?? null,
      frameAgeMs: Math.max(0, frameAgeMs),
      packetRateHz: finiteSensorNumber(lastFrame?.packetRateHz) !== null ? Number(lastFrame.packetRateHz) : null,
      latencyMs: finiteSensorNumber(lastFrame?.latencyMs) !== null ? Number(lastFrame.latencyMs) : null,
      capabilityScore: finiteSensorNumber(d.capabilityScore) !== null ? Math.max(0, Math.min(1, Number(d.capabilityScore))) : null,
    })));
  }, [isScanning, connected, lastFrame, setDetections]);
}