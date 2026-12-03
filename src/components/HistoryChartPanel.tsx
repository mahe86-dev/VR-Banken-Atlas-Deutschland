import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, LineChart as LineChartIcon, X } from 'lucide-react';
import { DistrictRecord, MetricDefinition } from '../types/metrics';
import {
  computeCagr,
  computeTotalChangePct,
  formatMetricValue,
  formatSignedPercent,
  formatSignedPoints,
  isGrowthMetric,
} from '../utils/format';

interface HistoryChartPanelProps {
  district: DistrictRecord;
  metric: MetricDefinition;
  years: number[];
  includeSpecialBanks: boolean;
  nationalAveragesByYear: Record<string, Record<string, number>>;
  selectedYear: number;
  onSelectYear: (year: number) => void;
  onClose: () => void;
  isDark: boolean;
}

export const HistoryChartPanel: React.FC<HistoryChartPanelProps> = ({
  district,
  metric,
  years,
  includeSpecialBanks,
  nationalAveragesByYear,
  selectedYear,
  onSelectYear,
  onClose,
  isDark,
}) => {
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [showBenchmark, setShowBenchmark] = useState<boolean>(!metric.isAdditive);

  const histSource = includeSpecialBanks ? district.history : district.historyExclSpecial;
  // Quoten (LDR, Sparanteil) werden in Prozentpunkten verglichen, Wachstumsraten gar nicht.
  const isQuota = metric.unit === 'percent' && !isGrowthMetric(metric.id);
  const isLand = district.type === 'Bundesland';
  // Vergleichswert: additive Größen = Durchschnitt je Bezirk mit VR-Hauptsitz;
  // Quoten, Pro-Kopf-Werte und Wachstumsraten = Wert für Deutschland insgesamt.
  const benchmarkLabel = metric.isAdditive
    ? isLand
      ? 'Ø je Bundesland'
      : 'Ø je Kreis mit Hauptsitz'
    : 'Deutschland gesamt';

  const series = useMemo(() => {
    return years.map((yr, idx) => {
      const ys = String(yr);
      const ym = histSource[ys];
      const val = ym && ym.bankCount > 0 ? ym[metric.id] : null;
      const prevYs = idx > 0 ? String(years[idx - 1]) : null;
      const prevYm = prevYs ? histSource[prevYs] : null;
      const prevVal = prevYm && prevYm.bankCount > 0 ? prevYm[metric.id] : null;
      const deltaPct =
        val !== null && prevVal !== null && prevVal > 0 && metric.unit !== 'percent'
          ? ((val - prevVal) / prevVal) * 100
          : null;
      const deltaPts = val !== null && prevVal !== null && isQuota ? val - prevVal : null;
      const avgVal = nationalAveragesByYear[ys]?.[metric.id] ?? null;
      return {
        year: yr,
        value: val,
        benchmark: avgVal,
        deltaPct,
        deltaPts,
      };
    });
  }, [years, histSource, metric.id, metric.unit, isQuota, nationalAveragesByYear]);

  const validPoints = series.filter((p) => p.value !== null) as Array<{
    year: number;
    value: number;
    benchmark: number | null;
    deltaPct: number | null;
    deltaPts: number | null;
  }>;

  const firstPt = validPoints[0];
  const lastPt = validPoints[validPoints.length - 1];
  const totalChange =
    firstPt && lastPt && validPoints.length >= 2 && metric.unit !== 'percent'
      ? computeTotalChangePct(firstPt.value, lastPt.value)
      : null;
  const totalChangePts = firstPt && lastPt && validPoints.length >= 2 && isQuota ? lastPt.value - firstPt.value : null;
  const cagr =
    firstPt && lastPt && lastPt.year > firstPt.year && metric.unit !== 'percent'
      ? computeCagr(firstPt.value, lastPt.value, lastPt.year - firstPt.year)
      : null;

  const strokePrimary = isDark ? '#4c8bf5' : '#0d3b86';
  const strokeBenchmark = isDark ? '#e0b341' : '#b4821a';
  const gridColor = isDark ? '#1e3150' : '#e2e8f0';
  const axisColor = isDark ? '#8aa0be' : '#64748b';

  const customTooltip = ({ active, payload, label }: {
    active?: boolean;
    payload?: Array<{ dataKey: string; value: number | null; payload: { deltaPct: number | null; deltaPts: number | null } }>;
    label?: number;
  }) => {
    if (!active || !payload || payload.length === 0) return null;
    const mainEntry = payload.find((p) => p.dataKey === 'value');
    const bmEntry = payload.find((p) => p.dataKey === 'benchmark');
    const delta = mainEntry?.payload?.deltaPct ?? null;
    const deltaPts = mainEntry?.payload?.deltaPts ?? null;

    return (
      <div
        className="rounded-lg border px-3 py-2 text-xs shadow-lg"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div className="font-mono-num mb-1 font-bold" style={{ color: 'var(--text-primary)' }}>
          Geschäftsjahr {label}
        </div>
        <div className="flex items-center justify-between gap-4">
          <span style={{ color: 'var(--text-muted)' }}>{district.name}:</span>
          <span className="font-mono-num font-bold" style={{ color: strokePrimary }}>
            {formatMetricValue(mainEntry?.value, metric.unit, false)}
          </span>
        </div>
        {delta !== null && (
          <div className="flex items-center justify-between gap-4 pt-0.5">
            <span style={{ color: 'var(--text-muted)' }}>Zum Vorjahr:</span>
            <span
              className="font-mono-num font-semibold"
              style={{ color: delta >= 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)' }}
            >
              {formatSignedPercent(delta)}
            </span>
          </div>
        )}
        {deltaPts !== null && (
          <div className="flex items-center justify-between gap-4 pt-0.5">
            <span style={{ color: 'var(--text-muted)' }}>Zum Vorjahr:</span>
            <span
              className="font-mono-num font-semibold"
              style={{ color: deltaPts >= 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)' }}
            >
              {formatSignedPoints(deltaPts)}
            </span>
          </div>
        )}
        {showBenchmark && bmEntry && bmEntry.value !== null && (
          <div className="mt-1 flex items-center justify-between gap-4 border-t pt-1" style={{ borderColor: 'var(--border-subtle)' }}>
            <span style={{ color: 'var(--text-muted)' }}>{benchmarkLabel}:</span>
            <span className="font-mono-num font-semibold" style={{ color: strokeBenchmark }}>
              {formatMetricValue(bmEntry.value, metric.unit, false)}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="rounded-xl border p-4 shadow-xs"
      style={{
        backgroundColor: 'var(--bg-surface-alt)',
        borderColor: 'color-mix(in srgb, var(--accent-primary) 35%, var(--border-subtle))',
      }}
    >
      {/* Chart Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent-primary) 14%, transparent)',
                color: 'var(--accent-primary)',
              }}
            >
              Historischer Verlauf
            </span>
            <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {years[0]}–{years[years.length - 1]}
            </span>
          </div>
          <h4 className="mt-1 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            {metric.label} — {district.name}
          </h4>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Benchmark Toggle */}
          <button
            type="button"
            onClick={() => setShowBenchmark((v) => !v)}
            title={
              metric.isAdditive
                ? `Vergleichslinie: Durchschnitt je ${isLand ? 'Bundesland' : 'Kreis'} mit eigenem VR-Bank-Hauptsitz`
                : 'Vergleichslinie: Wert für Deutschland insgesamt (Summe aller Banken)'
            }
            className="rounded-md border px-2 py-1 text-[11px] font-medium transition"
            style={{
              backgroundColor: showBenchmark
                ? 'color-mix(in srgb, var(--accent-gold) 15%, var(--bg-surface))'
                : 'var(--bg-surface)',
              borderColor: showBenchmark ? 'var(--accent-gold)' : 'var(--border-subtle)',
              color: showBenchmark ? 'var(--accent-gold)' : 'var(--text-muted)',
            }}
          >
            {metric.isAdditive ? 'Ø-Vergleich' : 'DE-Vergleich'}
          </button>

          {/* Chart Type Toggle */}
          <div
            className="flex rounded-md border p-0.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setChartType('area')}
              title="Liniendiagramm"
              className="rounded p-1 transition"
              style={{
                backgroundColor: chartType === 'area' ? 'var(--accent-primary)' : 'transparent',
                color: chartType === 'area' ? '#fff' : 'var(--text-muted)',
              }}
            >
              <LineChartIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setChartType('bar')}
              title="Balkendiagramm"
              className="rounded p-1 transition"
              style={{
                backgroundColor: chartType === 'bar' ? 'var(--accent-primary)' : 'transparent',
                color: chartType === 'bar' ? '#fff' : 'var(--text-muted)',
              }}
            >
              <BarChart3 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Diagramm schließen"
            className="rounded-md p-1 transition hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Period Summary Pills */}
      {validPoints.length >= 2 && (
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <div
            className="rounded-lg border px-2.5 py-1"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <span style={{ color: 'var(--text-muted)' }}>Start ({firstPt.year}): </span>
            <span className="font-mono-num font-semibold" style={{ color: 'var(--text-primary)' }}>
              {formatMetricValue(firstPt.value, metric.unit, true)}
            </span>
          </div>
          <div
            className="rounded-lg border px-2.5 py-1"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <span style={{ color: 'var(--text-muted)' }}>Aktuell ({lastPt.year}): </span>
            <span className="font-mono-num font-semibold" style={{ color: 'var(--text-primary)' }}>
              {formatMetricValue(lastPt.value, metric.unit, true)}
            </span>
          </div>
          {totalChange !== null && (
            <div
              className="rounded-lg border px-2.5 py-1"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <span style={{ color: 'var(--text-muted)' }}>Gesamt: </span>
              <span
                className="font-mono-num font-bold"
                style={{ color: totalChange >= 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)' }}
              >
                {formatSignedPercent(totalChange)}
              </span>
            </div>
          )}
          {totalChangePts !== null && (
            <div
              className="rounded-lg border px-2.5 py-1"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <span style={{ color: 'var(--text-muted)' }}>Gesamt: </span>
              <span
                className="font-mono-num font-bold"
                style={{ color: totalChangePts >= 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)' }}
              >
                {formatSignedPoints(totalChangePts)}
              </span>
            </div>
          )}
          {cagr !== null && (
            <div
              className="rounded-lg border px-2.5 py-1"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <span style={{ color: 'var(--text-muted)' }}>CAGR p.a.: </span>
              <span
                className="font-mono-num font-semibold"
                style={{ color: cagr >= 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)' }}
              >
                {formatSignedPercent(cagr)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Recharts Container */}
      <div className="mt-4 h-60 w-full">
        {validPoints.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Keine historischen Werte für diese Kennzahl vorhanden.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'area' ? (
              showBenchmark ? (
                <ComposedChart
                  data={series}
                  margin={{ top: 14, right: 14, left: 8, bottom: 2 }}
                  onClick={(state) => {
                    if (state?.activeLabel) onSelectYear(Number(state.activeLabel));
                  }}
                >
                  <defs>
                    <linearGradient id="vrAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={strokePrimary} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={strokePrimary} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={76}
                    tickFormatter={(v) => formatMetricValue(v, metric.unit, true)}
                  />
                  <Tooltip content={customTooltip as never} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={strokePrimary}
                    strokeWidth={2.5}
                    fill="url(#vrAreaGrad)"
                    dot={{ r: 4, fill: strokePrimary, strokeWidth: 2, stroke: isDark ? '#0f192b' : '#ffffff' }}
                    activeDot={{ r: 6, fill: strokeBenchmark }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="benchmark"
                    stroke={strokeBenchmark}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    connectNulls
                  />
                </ComposedChart>
              ) : (
                <AreaChart
                  data={series}
                  margin={{ top: 14, right: 14, left: 8, bottom: 2 }}
                  onClick={(state) => {
                    if (state?.activeLabel) onSelectYear(Number(state.activeLabel));
                  }}
                >
                  <defs>
                    <linearGradient id="vrAreaGradSingle" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={strokePrimary} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={strokePrimary} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={76}
                    tickFormatter={(v) => formatMetricValue(v, metric.unit, true)}
                  />
                  <Tooltip content={customTooltip as never} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={strokePrimary}
                    strokeWidth={2.5}
                    fill="url(#vrAreaGradSingle)"
                    dot={{ r: 4, fill: strokePrimary, strokeWidth: 2, stroke: isDark ? '#0f192b' : '#ffffff' }}
                    activeDot={{ r: 6, fill: strokeBenchmark }}
                    connectNulls
                  />
                </AreaChart>
              )
            ) : (
              <BarChart
                data={series}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                onClick={(state) => {
                  if (state?.activeLabel) onSelectYear(Number(state.activeLabel));
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="year" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={64}
                  tickFormatter={(v) => formatMetricValue(v, metric.unit, true)}
                />
                <Tooltip content={customTooltip as never} />
                <Bar dataKey="value" fill={strokePrimary} radius={[4, 4, 0, 0]} maxBarSize={38} />
                {showBenchmark && <Bar dataKey="benchmark" fill={strokeBenchmark} radius={[4, 4, 0, 0]} maxBarSize={24} />}
              </BarChart>
            )}
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
        <span>Tipp: Klick auf ein Jahr im Chart wechselt das aktive Berichtsjahr ({selectedYear}).</span>
        <span>Quelle: {metric.source}</span>
      </div>
    </div>
  );
};
