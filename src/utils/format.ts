import { MetricDefinition, MetricKey, MetricUnit } from '../types/metrics';

const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatMetricValue(
  value: number | null | undefined,
  unit: MetricUnit,
  compact = false
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'k. A.';
  }

  switch (unit) {
    case 'mio_eur': {
      const abs = Math.abs(value);
      if (abs >= 1000) {
        const mrd = value / 1000;
        return compact ? `${nf1.format(mrd)} Mrd. €` : `${nf2.format(mrd)} Mrd. €`;
      }
      return compact ? `${nf0.format(value)} Mio. €` : `${nf1.format(value)} Mio. €`;
    }
    case 'eur':
      return `${nf0.format(value)} €`;
    case 'percent':
      return `${nf1.format(value)} %`;
    case 'count':
      return nf0.format(value);
  }
}

export function formatSignedPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : '';
  return `${sign}${nf1.format(value)} %`;
}

/** Vorzeichenbehaftete Differenz in Prozentpunkten, z. B. „+1,2 %-Pkt.“ */
export function formatSignedPoints(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : '';
  return `${sign}${nf1.format(value)} %-Pkt.`;
}

export function formatInteger(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'k. A.';
  }
  return nf0.format(value);
}

export function formatMioToSmartEur(mio: number | null | undefined): string {
  return formatMetricValue(mio, 'mio_eur', false);
}

/** Formats Euro amounts (e.g. board compensation) concisely in Tsd. € or Mio. €; returns '' when unknown. */
export function formatEurCompact(eur: number | null | undefined): string {
  if (eur === null || eur === undefined || Number.isNaN(eur)) {
    return '';
  }
  const abs = Math.abs(eur);
  if (abs >= 1_000_000) {
    return `${nf2.format(eur / 1_000_000)} Mio. €`;
  }
  if (abs >= 1_000) {
    return `${nf0.format(Math.round(eur / 1_000))} Tsd. €`;
  }
  return `${nf0.format(eur)} €`;
}

export function computeCagr(startVal: number, endVal: number, yearsDiff: number): number | null {
  if (startVal <= 0 || endVal <= 0 || yearsDiff <= 0) return null;
  return (Math.pow(endVal / startVal, 1 / yearsDiff) - 1) * 100;
}

export function computeTotalChangePct(startVal: number, endVal: number): number | null {
  if (startVal <= 0) return null;
  return ((endVal - startVal) / startVal) * 100;
}

export function getMetricStep(metric: MetricDefinition, min: number, max: number): number {
  const span = max - min;
  if (metric.unit === 'count') return 1;
  if (metric.unit === 'percent') return 0.5;
  if (span <= 10) return 0.1;
  if (span <= 200) return 1;
  if (span <= 2000) return 10;
  if (span <= 20000) return 50;
  return 100;
}

/** Rundet Gleitkomma-Artefakte (z. B. 0.30000000000000004) auf die Nachkommastellen der Schrittweite. */
function roundToStep(value: number, step: number): number {
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  return Number(value.toFixed(decimals));
}

/**
 * Richtet den Slider-Wertebereich auf die Schrittweite aus, damit (max − min) ein ganzzahliges
 * Vielfaches von step ist. Sonst kann ein <input type="range"> das Maximum nicht erreichen und
 * der Bezirk mit dem höchsten Wert fällt beim Ziehen des rechten Reglers sofort aus dem Filter.
 */
export function alignDomainToStep(min: number, max: number, step: number): [number, number] {
  const lo = roundToStep(Math.floor(min / step + 1e-9) * step, step);
  let hi = roundToStep(Math.ceil(max / step - 1e-9) * step, step);
  if (hi <= lo) hi = roundToStep(lo + step, step);
  return [lo, hi];
}

export function isGrowthMetric(id: MetricKey): boolean {
  return id === 'yoyBilanzsummePct' || id === 'yoyEinlagenPct' || id === 'yoyKreditePct';
}
