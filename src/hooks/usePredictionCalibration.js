import { useMemo } from 'react';
import { evaluatePredictionCalibration } from '../lib/predictionCalibration.js';

/**
 * Descriptive forecast error telemetry only. It cannot promote a model,
 * alter measured state, or establish calibrated probabilities.
 */
export default function usePredictionCalibration(predictions, observations) {
  return useMemo(
    () => evaluatePredictionCalibration(predictions, observations),
    [predictions, observations],
  );
}
