export type ProgressMetrics = { max: number; value: number; ratio: number };

export function getProgressMetrics(value: number, max = 100): ProgressMetrics {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = Number.isFinite(value) ? Math.min(Math.max(value, 0), safeMax) : 0;
  return { max: safeMax, value: safeValue, ratio: safeValue / safeMax };
}
