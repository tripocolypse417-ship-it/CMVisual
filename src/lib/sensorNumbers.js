/** Numeric ingress contract: explicit finite decimal values only; zero is not missing. */
export function finiteSensorNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return null;
  const n=Number(value);
  return Number.isFinite(n)?n:null;
}
export function hasPolarMeasurement(d) {
  if (!d || typeof d !== 'object') return false;
  const a=finiteSensorNumber(d.angle), r=finiteSensorNumber(d.distance);
  return a!==null && a>=0 && a<=360 && r!==null && r>=0;
}
