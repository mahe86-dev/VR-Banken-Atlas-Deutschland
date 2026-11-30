import { interpolateRgbBasis } from 'd3-interpolate';
import { ColorScheme } from '../types/metrics';

export interface ColorScaleResult {
  getColor: (value: number | null | undefined) => string;
  stops: string[];
  domainMin: number;
  domainMax: number;
  clampMax: number;
  isDiverging: boolean;
}

const PALETTES = {
  light: {
    sequential_navy: ['#dce8f7', '#9ec0e8', '#4f83cc', '#1c4d9c', '#0b2554'],
    sequential_teal: ['#d7f0ea', '#8fd1c4', '#3aa08f', '#136d63', '#093f3b'],
    diverging_growth: ['#b91c2c', '#e68c93', '#ebeef3', '#6ec3a7', '#0b7157'],
  },
  dark: {
    sequential_navy: ['#172b4d', '#224782', '#2f6cc0', '#5897eb', '#a6ceff'],
    sequential_teal: ['#123134', '#185458', '#1f8282', '#3eb8ad', '#93eadf'],
    diverging_growth: ['#e04f5f', '#8d3645', '#2a374d', '#1c7c66', '#2bd4a3'],
  },
};

export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function buildColorScale(
  values: number[],
  scheme: ColorScheme,
  isDark: boolean
): ColorScaleResult {
  const mode = isDark ? 'dark' : 'light';
  const stops = PALETTES[mode][scheme];
  const emptyColor = isDark ? '#162238' : '#dfe5ee';

  if (values.length === 0) {
    return {
      getColor: () => emptyColor,
      stops,
      domainMin: 0,
      domainMax: 1,
      clampMax: 1,
      isDiverging: scheme === 'diverging_growth',
    };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const interpolator = interpolateRgbBasis(stops);

  if (scheme === 'diverging_growth') {
    const p05 = Math.abs(quantile(sorted, 0.04));
    const p95 = Math.abs(quantile(sorted, 0.96));
    const bound = Math.max(p05, p95, 5);
    return {
      getColor: (val) => {
        if (val === null || val === undefined || Number.isNaN(val)) return emptyColor;
        const clamped = Math.max(-bound, Math.min(bound, val));
        const t = (clamped + bound) / (2 * bound);
        return interpolator(t);
      },
      stops,
      domainMin: min,
      domainMax: max,
      clampMax: bound,
      isDiverging: true,
    };
  }

  // Sequential scale: clamp top 4% outliers so financial centers (e.g., apoBank Düsseldorf) don't flatten the rest of Germany
  const p96 = sorted.length > 20 ? quantile(sorted, 0.96) : max;
  const effectiveMax = p96 > min ? p96 : max > min ? max : min + 1;

  return {
    getColor: (val) => {
      if (val === null || val === undefined || Number.isNaN(val)) return emptyColor;
      const linear = Math.max(0, Math.min(1, (val - min) / (effectiveMax - min)));
      // Mild power curve improves visual differentiation in the dense lower/middle range
      const t = Math.pow(linear, 0.65);
      return interpolator(t);
    },
    stops,
    domainMin: min,
    domainMax: max,
    clampMax: effectiveMax,
    isDiverging: false,
  };
}

export function buildHistogramBins(
  values: number[],
  min: number,
  max: number,
  binCount = 28
): number[] {
  const bins = new Array<number>(binCount).fill(0);
  if (values.length === 0 || max <= min) return bins;
  const span = max - min;
  for (const v of values) {
    const ratio = Math.max(0, Math.min(0.999999, (v - min) / span));
    const idx = Math.floor(ratio * binCount);
    bins[idx] += 1;
  }
  const maxBin = Math.max(...bins, 1);
  return bins.map((c) => c / maxBin);
}
