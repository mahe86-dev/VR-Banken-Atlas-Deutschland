import { describe, expect, it } from 'vitest';
import {
  alignDomainToStep,
  computeCagr,
  computeTotalChangePct,
  formatEurCompact,
  formatMetricValue,
  formatSignedPercent,
  formatSignedPoints,
} from './format';
import { buildColorScale, buildHistogramBins, quantile } from './colorScale';

describe('Financial number formatting', () => {
  it('formats Mio. € and automatically scales >= 1000 Mio. € to Mrd. €', () => {
    expect(formatMetricValue(450.5, 'mio_eur')).toBe('450,5 Mio. €');
    expect(formatMetricValue(12481.65, 'mio_eur')).toBe('12,48 Mrd. €');
    expect(formatMetricValue(12481.65, 'mio_eur', true)).toBe('12,5 Mrd. €');
  });

  it('formats per-capita EUR, percent, and null values cleanly', () => {
    expect(formatMetricValue(14500, 'eur')).toBe('14.500 €');
    expect(formatMetricValue(84.25, 'percent')).toBe('84,3 %');
    expect(formatMetricValue(null, 'mio_eur')).toBe('k. A.');
    expect(formatSignedPercent(4.2)).toBe('+4,2 %');
    expect(formatSignedPercent(-1.7)).toBe('-1,7 %');
  });

  it('formats board compensation in Mio./Tsd. € and leaves unknown values empty', () => {
    expect(formatEurCompact(6577000)).toBe('6,58 Mio. €');
    expect(formatEurCompact(530247)).toBe('530 Tsd. €');
    expect(formatEurCompact(null)).toBe('');
    expect(formatEurCompact(undefined)).toBe('');
  });

  it('computes CAGR and total percentage change accurately', () => {
    const cagr = computeCagr(100, 146.41, 4);
    expect(cagr).not.toBeNull();
    expect(cagr!).toBeCloseTo(10.0, 2);
    expect(computeTotalChangePct(200, 250)).toBeCloseTo(25.0, 2);
    expect(computeCagr(0, 100, 5)).toBeNull();
  });
});

describe('Color scale and histogram helpers', () => {
  it('calculates quantiles correctly', () => {
    expect(quantile([10, 20, 30, 40, 50], 0.5)).toBe(30);
    expect(quantile([10, 20, 30, 40, 50], 0)).toBe(10);
    expect(quantile([10, 20, 30, 40, 50], 1)).toBe(50);
  });

  it('produces valid colors for sequential and diverging scales', () => {
    const seq = buildColorScale([10, 50, 100, 500, 2000], 'sequential_navy', false);
    expect(seq.getColor(10)).toMatch(/^rgb/);
    expect(seq.getColor(2000)).toMatch(/^rgb/);
    expect(seq.getColor(null)).toBe('#dfe5ee');

    const div = buildColorScale([-8, -2, 0, 3, 9], 'diverging_growth', false);
    expect(div.isDiverging).toBe(true);
    expect(div.getColor(-5)).toMatch(/^rgb/);
    expect(div.getColor(5)).toMatch(/^rgb/);
  });

  it('builds normalized histogram bins', () => {
    const bins = buildHistogramBins([1, 2, 2, 3, 10], 0, 10, 5);
    expect(bins).toHaveLength(5);
    expect(Math.max(...bins)).toBe(1);
  });
});

describe('Slider-Wertebereich', () => {
  it('richtet min/max auf die Schrittweite aus, damit das Maximum erreichbar ist', () => {
    // Vorher: domainMax = 12481.7 bei step 50 → (max − min) kein Vielfaches von step,
    // der größte Bezirk fiel beim Bewegen des rechten Reglers aus dem Filter.
    expect(alignDomainToStep(12.3, 12481.65, 50)).toEqual([0, 12500]);
    expect(alignDomainToStep(61.26, 112.04, 0.5)).toEqual([61, 112.5]);
    expect(alignDomainToStep(0.3, 0.7, 0.1)).toEqual([0.3, 0.7]);
    expect(alignDomainToStep(-3.27, 8.01, 0.5)).toEqual([-3.5, 8.5]);
    expect(alignDomainToStep(5, 5, 1)).toEqual([5, 6]);
  });

  it('formatiert Differenzen von Quoten in Prozentpunkten', () => {
    expect(formatSignedPoints(1.23)).toBe('+1,2 %-Pkt.');
    expect(formatSignedPoints(-0.5)).toBe('-0,5 %-Pkt.');
    expect(formatSignedPoints(null)).toBe('—');
  });
});
