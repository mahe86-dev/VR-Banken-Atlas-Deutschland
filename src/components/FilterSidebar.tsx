import React, { useMemo } from 'react';
import { Filter, Info, RotateCcw, SlidersHorizontal, Trophy } from 'lucide-react';
import {
  CATEGORY_LABELS,
  DistrictRecord,
  METRIC_DEFINITIONS,
  MetricCategory,
  MetricDefinition,
  MetricKey,
} from '../types/metrics';
import { ColorScaleResult, buildHistogramBins } from '../utils/colorScale';
import { formatMetricValue, getMetricStep } from '../utils/format';

interface FilterSidebarProps {
  selectedMetric: MetricDefinition;
  onSelectMetric: (metric: MetricKey) => void;
  domainMin: number;
  domainMax: number;
  range: [number, number];
  onChangeRange: (next: [number, number]) => void;
  onResetRange: () => void;
  includeSpecialBanks: boolean;
  onToggleSpecialBanks: (val: boolean) => void;
  colorScale: ColorScaleResult;
  allValues: number[];
  matchedDistricts: Array<{ district: DistrictRecord; value: number }>;
  totalWithData: number;
  totalDistricts: number;
  onSelectDistrict: (id: string) => void;
}

const CATEGORIES: MetricCategory[] = ['volumen', 'relationen', 'wachstum', 'struktur'];

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  selectedMetric,
  onSelectMetric,
  domainMin,
  domainMax,
  range,
  onChangeRange,
  onResetRange,
  includeSpecialBanks,
  onToggleSpecialBanks,
  colorScale,
  allValues,
  matchedDistricts,
  totalWithData,
  totalDistricts,
  onSelectDistrict,
}) => {
  const step = useMemo(
    () => getMetricStep(selectedMetric, domainMin, domainMax),
    [selectedMetric, domainMin, domainMax]
  );

  const histogram = useMemo(
    () => buildHistogramBins(allValues, domainMin, domainMax, 28),
    [allValues, domainMin, domainMax]
  );

  const isFiltered =
    domainMax > domainMin &&
    (range[0] > domainMin + step * 0.1 || range[1] < domainMax - step * 0.1);

  const span = Math.max(domainMax - domainMin, 1e-6);
  const leftPct = Math.max(0, Math.min(100, ((range[0] - domainMin) / span) * 100));
  const rightPct = Math.max(0, Math.min(100, ((range[1] - domainMin) / span) * 100));

  const topDistricts = useMemo(
    () => [...matchedDistricts].sort((a, b) => b.value - a.value).slice(0, 6),
    [matchedDistricts]
  );

  const filteredSum = useMemo(() => {
    if (!selectedMetric.isAdditive) return null;
    return matchedDistricts.reduce((acc, item) => acc + item.value, 0);
  }, [matchedDistricts, selectedMetric.isAdditive]);

  const gradientCss = `linear-gradient(to right, ${colorScale.stops.join(', ')})`;

  return (
    <aside
      className="flex w-full flex-col gap-4 border-b p-4 md:w-[320px] md:shrink-0 md:overflow-y-auto md:border-r md:border-b-0 xl:w-[360px]"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* 1. Metric Dropdown Selector */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="metric-select"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <Filter className="h-3.5 w-3.5" />
            Kenngröße für Kartenfärbung
          </label>
        </div>

        <select
          id="metric-select"
          value={selectedMetric.id}
          onChange={(e) => onSelectMetric(e.target.value as MetricKey)}
          className="w-full cursor-pointer rounded-lg border px-3 py-2.5 text-sm font-semibold shadow-xs transition outline-none focus:ring-2 focus:ring-blue-500/30"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          {CATEGORIES.map((cat) => (
            <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
              {METRIC_DEFINITIONS.filter((m) => m.category === cat).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        <div
          className="rounded-lg border px-3 py-2 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <p>{selectedMetric.description}</p>
          {selectedMetric.formula && (
            <p className="font-mono-num mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Formel: {selectedMetric.formula}
            </p>
          )}
        </div>
      </section>

      {/* 2. Dual-Thumb Range Slider with Distribution Histogram */}
      <section
        className="space-y-3 rounded-xl border p-3.5"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between">
          <span
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Wertebereich eingrenzen
          </span>
          {isFiltered && (
            <button
              type="button"
              onClick={onResetRange}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition hover:bg-blue-500/10"
              style={{ color: 'var(--accent-primary)' }}
            >
              <RotateCcw className="h-3 w-3" />
              Zurücksetzen
            </button>
          )}
        </div>

        {/* Mini Histogram */}
        <div className="relative pt-1">
          <div className="flex h-11 items-end gap-[2px] px-1">
            {histogram.map((normHeight, idx) => {
              const binPosPct = ((idx + 0.5) / histogram.length) * 100;
              const inRange = binPosPct >= leftPct && binPosPct <= rightPct;
              return (
                <div
                  key={idx}
                  className="flex-1 rounded-t-[2px] transition-colors"
                  style={{
                    height: `${Math.max(normHeight * 100, normHeight > 0 ? 10 : 3)}%`,
                    backgroundColor: inRange ? 'var(--accent-primary)' : 'var(--border-strong)',
                    opacity: inRange ? 0.85 : 0.35,
                  }}
                />
              );
            })}
          </div>

          {/* Dual Slider Track */}
          <div className="relative mt-1 flex h-6 items-center">
            <div
              className="h-1.5 w-full rounded-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
            <div
              className="absolute h-1.5 rounded-full"
              style={{
                left: `${leftPct}%`,
                width: `${Math.max(0, rightPct - leftPct)}%`,
                backgroundColor: 'var(--accent-primary)',
              }}
            />
            <input
              type="range"
              aria-label="Minimaler Wertebereich"
              min={domainMin}
              max={domainMax}
              step={step}
              value={range[0]}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangeRange([Math.min(v, range[1]), range[1]]);
              }}
              className="dual-range-input absolute inset-0 h-full w-full"
            />
            <input
              type="range"
              aria-label="Maximaler Wertebereich"
              min={domainMin}
              max={domainMax}
              step={step}
              value={range[1]}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangeRange([range[0], Math.max(v, range[0])]);
              }}
              className="dual-range-input absolute inset-0 h-full w-full"
            />
          </div>
        </div>

        {/* Min / Max Readouts */}
        <div className="grid grid-cols-2 gap-2">
          <div
            className="rounded-lg border px-2.5 py-1.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Minimum
            </div>
            <div className="font-mono-num text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {formatMetricValue(range[0], selectedMetric.unit, true)}
            </div>
          </div>
          <div
            className="rounded-lg border px-2.5 py-1.5 text-right"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Maximum
            </div>
            <div className="font-mono-num text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {formatMetricValue(range[1], selectedMetric.unit, true)}
            </div>
          </div>
        </div>

        {/* Active Filter Counter */}
        <div
          className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 9%, transparent)',
            color: 'var(--text-primary)',
          }}
        >
          <span>Hervorgehobene Bezirke:</span>
          <span className="font-mono-num font-bold" style={{ color: 'var(--accent-primary)' }}>
            {matchedDistricts.length} / {totalWithData}
          </span>
        </div>
        {filteredSum !== null && (
          <div className="flex items-center justify-between px-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>Summe im Auswahlbereich:</span>
            <span className="font-mono-num font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {formatMetricValue(filteredSum, selectedMetric.unit, false)}
            </span>
          </div>
        )}
      </section>

      {/* 3. Special / Supraregional Banks Toggle */}
      <section
        className="flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="space-y-0.5">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            Überregionale Institute einbeziehen
          </div>
          <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            apoBank, BBBank, Sparda-, PSD- &amp; Spezialbanken (verhindert bei Ausblendung Verzerrungen an Einzelstandorten).
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={includeSpecialBanks}
          onClick={() => onToggleSpecialBanks(!includeSpecialBanks)}
          className="relative mt-0.5 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors"
          style={{
            backgroundColor: includeSpecialBanks ? 'var(--accent-primary)' : 'var(--border-strong)',
          }}
        >
          <span
            className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform"
            style={{ transform: includeSpecialBanks ? 'translateX(18px)' : 'translateX(3px)' }}
          />
        </button>
      </section>

      {/* 4. Color Scale Legend */}
      <section className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          <span>Farbskala ({selectedMetric.shortLabel})</span>
          {!colorScale.isDiverging && colorScale.clampMax < domainMax && (
            <span className="font-normal normal-case" title="Skala oberhalb des 96. Perzentils gekappt für besseren Kontrast">
              96%-Skalierung
            </span>
          )}
        </div>
        <div className="h-3 w-full rounded-full border" style={{ background: gradientCss, borderColor: 'var(--border-subtle)' }} />
        <div className="font-mono-num flex justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          <span>
            {colorScale.isDiverging
              ? `≤ -${colorScale.clampMax.toFixed(0)} %`
              : formatMetricValue(domainMin, selectedMetric.unit, true)}
          </span>
          {colorScale.isDiverging && <span>0 %</span>}
          <span>
            {colorScale.isDiverging
              ? `≥ +${colorScale.clampMax.toFixed(0)} %`
              : `${colorScale.clampMax < domainMax ? '≥ ' : ''}${formatMetricValue(colorScale.clampMax, selectedMetric.unit, true)}`}
          </span>
        </div>

        {/* Neutral & Muted Legend Items */}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded-[3px] border"
              style={{ backgroundColor: 'var(--map-empty)', borderColor: 'var(--border-strong)' }}
            />
            <span>Kein Hauptsitz ({totalDistricts - totalWithData})</span>
          </div>
          {isFiltered && (
            <div className="flex items-center gap-1.5">
              <span
                className="inline-block h-3 w-3 rounded-[3px] border opacity-45"
                style={{ backgroundColor: 'var(--map-muted)', borderColor: 'var(--border-strong)' }}
              />
              <span>Außerhalb Filter</span>
            </div>
          )}
        </div>
      </section>

      {/* 5. Top Filtered Districts Ranking */}
      <section className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between">
          <span
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <Trophy className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
            Top-Bezirke im Filter
          </span>
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            Klick für Dossier
          </span>
        </div>

        <div className="space-y-1">
          {topDistricts.length === 0 ? (
            <div className="rounded-lg border p-3 text-center text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
              Keine Bezirke im gewählten Wertebereich.
            </div>
          ) : (
            topDistricts.map(({ district, value }, idx) => (
              <button
                key={district.id}
                type="button"
                onClick={() => onSelectDistrict(district.id)}
                className="group flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition hover:bg-blue-500/10"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="font-mono-num flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-semibold"
                    style={{
                      backgroundColor: idx < 3 ? 'color-mix(in srgb, var(--accent-gold) 18%, transparent)' : 'var(--bg-surface-alt)',
                      color: idx < 3 ? 'var(--accent-gold)' : 'var(--text-muted)',
                    }}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold group-hover:underline" style={{ color: 'var(--text-primary)' }}>
                      {district.name}
                    </div>
                    {district.type !== 'Bundesland' && (
                      <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {district.stateName}
                      </div>
                    )}
                  </div>
                </div>
                <span className="font-mono-num ml-2 shrink-0 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {formatMetricValue(value, selectedMetric.unit, true)}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-start gap-1.5 pt-2 text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
          <Info className="mt-0.5 h-3 w-3 shrink-0" />
          <span>
            Datenbasis: BVR-Jahreslisten (2018–2025) &amp; BKG VG2500. Bezirke ohne eigenen VR-Bank-Hauptsitz werden über Nachbarbezirke versorgt.
          </span>
        </div>
      </section>
    </aside>
  );
};
