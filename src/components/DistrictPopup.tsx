import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  LineChart as LineChartIcon,
  MapPin,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  DistrictRecord,
  METRIC_DEFINITIONS,
  METRIC_MAP,
  MetricKey,
  NationalYearBenchmark,
  RegionalBenchmark,
} from '../types/metrics';
import {
  formatEurCompact,
  formatInteger,
  formatMetricValue,
  formatSignedPercent,
  formatSignedPoints,
  isGrowthMetric,
} from '../utils/format';
import { HistoryChartPanel } from './HistoryChartPanel';

interface DistrictPopupProps {
  district: DistrictRecord;
  years: number[];
  selectedYear: number;
  onSelectYear: (year: number) => void;
  includeSpecialBanks: boolean;
  nationalAveragesByYear: Record<string, Record<string, number>>;
  nationalBenchmark: NationalYearBenchmark | undefined;
  regionalBenchmarks: RegionalBenchmark[];
  initialMetricId: MetricKey;
  onClose: () => void;
  isDark: boolean;
}

const BANK_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  standard: { label: 'Regional', color: 'var(--accent-primary)' },
  sparda: { label: 'Sparda', color: '#0d7a5f' },
  psd: { label: 'PSD', color: '#7c3aed' },
  spezial: { label: 'Spezial', color: 'var(--accent-gold)' },
};

export const DistrictPopup: React.FC<DistrictPopupProps> = ({
  district,
  years,
  selectedYear,
  onSelectYear,
  includeSpecialBanks,
  nationalAveragesByYear,
  nationalBenchmark,
  regionalBenchmarks,
  initialMetricId,
  onClose,
  isDark,
}) => {
  const [visualizedMetricId, setVisualizedMetricId] = useState<MetricKey | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const ys = String(selectedYear);
  const prevYs = String(selectedYear - 1);
  const histSource = includeSpecialBanks ? district.history : district.historyExclSpecial;
  const metrics = histSource[ys];
  const prevMetrics = histSource[prevYs];

  const banks = useMemo(() => {
    const list = district.banksByYear[ys] ?? [];
    return includeSpecialBanks ? list : list.filter((b) => !b.isSupraregional);
  }, [district.banksByYear, ys, includeSpecialBanks]);

  const matchingRegional = useMemo(
    () => regionalBenchmarks.find((rb) => rb.states.includes(district.stateCode)),
    [regionalBenchmarks, district.stateCode]
  );

  // Veränderung zum Vorjahr: relative Änderung in % für Volumina/Pro-Kopf-Werte,
  // absolute Änderung in Prozentpunkten für Quoten (LDR, Sparanteil) – eine relative
  // Änderung einer Quote („LDR +2,4 %") wäre missverständlich.
  const getYoYDelta = (metricId: MetricKey): { value: number; isPoints: boolean } | null => {
    if (!metrics || !prevMetrics || metrics.bankCount === 0 || prevMetrics.bankCount === 0) return null;
    if (isGrowthMetric(metricId)) return null;
    const cur = metrics[metricId];
    const prev = prevMetrics[metricId];
    if (cur === null || cur === undefined || prev === null || prev === undefined) return null;
    if (METRIC_MAP[metricId].unit === 'percent') {
      return { value: cur - prev, isPoints: true };
    }
    if (prev <= 0) return null;
    return { value: ((cur - prev) / prev) * 100, isPoints: false };
  };

  const hasBanks = Boolean(metrics && metrics.bankCount > 0);
  const visualizedMetric = visualizedMetricId ? METRIC_MAP[visualizedMetricId] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="district-popup-title"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Popup Header */}
        <div
          className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--accent-primary) 13%, transparent)',
                  color: 'var(--accent-primary)',
                }}
              >
                <MapPin className="h-3 w-3" />
                {district.type}
              </span>
              <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                {district.stateName} · AGS {district.id}
              </span>
            </div>
            <h2
              id="district-popup-title"
              className="text-lg font-bold tracking-tight sm:text-xl"
              style={{ color: 'var(--text-primary)' }}
            >
              {district.name}
            </h2>
            <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                <strong className="font-mono-num">{formatInteger(district.population)}</strong> Einwohner
              </span>
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                <strong className="font-mono-num">{metrics?.bankCount ?? 0}</strong> VR-Bank{metrics?.bankCount === 1 ? '' : 'en'} ({selectedYear})
              </span>
            </div>
          </div>

          {/* Right Header Controls: Local Year Switcher & Close */}
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="popup-year-select">
              Berichtsjahr
            </label>
            <select
              id="popup-year-select"
              value={selectedYear}
              onChange={(e) => onSelectYear(Number(e.target.value))}
              className="font-mono-num cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {[...years].reverse().map((yr) => (
                <option key={yr} value={yr}>
                  Jahr {yr}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onClose}
              aria-label="Popup schließen"
              className="flex h-8 w-8 items-center justify-center rounded-lg border transition hover:bg-black/5 dark:hover:bg-white/10"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Popup Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Active Historical Chart (opens right at the top when 'Visualisieren' is clicked!) */}
          {visualizedMetric && (
            <HistoryChartPanel
              key={`${district.id}-${visualizedMetric.id}`}
              district={district}
              metric={visualizedMetric}
              years={years}
              includeSpecialBanks={includeSpecialBanks}
              nationalAveragesByYear={nationalAveragesByYear}
              selectedYear={selectedYear}
              onSelectYear={onSelectYear}
              onClose={() => setVisualizedMetricId(null)}
              isDark={isDark}
            />
          )}

          {!hasBanks ? (
            <div
              className="rounded-xl border p-6 text-center"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Kein eigener VR-Bank-Hauptsitz im Jahr {selectedYear}
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                In diesem Bezirk befindet sich im Berichtsjahr {selectedYear} kein juristischer Hauptsitz einer
                {includeSpecialBanks ? '' : ' regionalen'} Genossenschaftsbank. Die Versorgung erfolgt über Filialen
                benachbarter Volks- und Raiffeisenbanken.
                {district.hasAnyBankAllYears && ' Wähle oben ein früheres Jahr, um historische Daten vor Fusionen anzuzeigen.'}
              </p>
            </div>
          ) : (
            <>
              {/* All Metrics Table/Cards with "Visualisieren" Button next to every metric */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Alle ermittelten Kennzahlen ({selectedYear})
                  </h3>
                  {!visualizedMetric && (
                    <button
                      type="button"
                      onClick={() => setVisualizedMetricId(initialMetricId)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition hover:opacity-90"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: '#ffffff',
                      }}
                    >
                      <LineChartIcon className="h-3.5 w-3.5" />
                      Verlauf ({METRIC_MAP[initialMetricId].shortLabel}) visualisieren
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {METRIC_DEFINITIONS.map((m) => {
                    const val = metrics[m.id];
                    const delta = getYoYDelta(m.id);
                    const isVisualized = visualizedMetricId === m.id;
                    const isMapMetric = initialMetricId === m.id;

                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition"
                        style={{
                          backgroundColor: isVisualized
                            ? 'color-mix(in srgb, var(--accent-primary) 7%, var(--bg-surface))'
                            : 'var(--bg-surface-alt)',
                          borderColor: isVisualized
                            ? 'var(--accent-primary)'
                            : isMapMetric
                            ? 'var(--border-strong)'
                            : 'var(--border-subtle)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                              {m.label}
                            </span>
                            {isMapMetric && (
                              <span
                                className="rounded px-1 py-0.2 text-[9px] font-bold uppercase"
                                style={{
                                  backgroundColor: 'color-mix(in srgb, var(--accent-gold) 18%, transparent)',
                                  color: 'var(--accent-gold)',
                                }}
                              >
                                Karte
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-baseline gap-2">
                            <span
                              className="font-mono-num text-base font-bold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {formatMetricValue(val, m.unit, false)}
                            </span>
                            {delta !== null && (
                              <span
                                className="font-mono-num text-[11px] font-semibold"
                                title={`Veränderung gegenüber ${selectedYear - 1}`}
                                style={{
                                  color: delta.value >= 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)',
                                }}
                              >
                                {delta.isPoints ? formatSignedPoints(delta.value) : formatSignedPercent(delta.value)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* "Visualisieren" Button directly beside each KPI */}
                        <button
                          type="button"
                          onClick={() =>
                            setVisualizedMetricId((prev) => (prev === m.id ? null : m.id))
                          }
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition"
                          style={{
                            backgroundColor: isVisualized ? 'var(--accent-primary)' : 'var(--bg-surface)',
                            borderColor: isVisualized ? 'var(--accent-primary)' : 'var(--border-strong)',
                            color: isVisualized ? '#ffffff' : 'var(--accent-primary)',
                          }}
                        >
                          <LineChartIcon className="h-3.5 w-3.5" />
                          <span>Visualisieren</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Individual VR-Banken in this District */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Ansässige VR-Banken im Bezirk ({banks.length})
                  </h3>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Sortiert nach BVR-Bundesrang ({selectedYear})
                  </span>
                </div>

                <div
                  className="overflow-x-auto rounded-xl border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr
                        className="border-b text-[10px] font-semibold uppercase tracking-wider"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <th className="px-3 py-2">Rang</th>
                        <th className="px-3 py-2">Institut &amp; Sitz</th>
                        <th className="px-3 py-2 text-right">Bilanzsumme</th>
                        <th className="px-3 py-2 text-right">Einlagen</th>
                        <th className="px-3 py-2 text-right">Kredite</th>
                        <th className="px-3 py-2 text-right">LDR</th>
                        <th className="px-3 py-2 text-right" title="Anzahl der Vorstandsmitglieder (falls veröffentlicht)">
                          Vorstände
                        </th>
                        <th className="px-3 py-2 text-right" title="Gesamtbezüge des Vorstands (falls öffentlich publiziert)">
                          Vorstand ges.
                        </th>
                        <th className="px-3 py-2 text-right" title="Durchschnittliche Vergütung pro Vorstandsmitglied">
                          Ø / Vorstand
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {banks.map((b) => {
                        const badge = BANK_TYPE_LABELS[b.bankType] ?? BANK_TYPE_LABELS.standard;
                        const bc = b.boardCompensation ?? null;
                        return (
                          <tr
                            key={`${b.rank}-${b.name}`}
                            className="border-b last:border-b-0"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <td className="font-mono-num px-3 py-2 font-semibold" style={{ color: 'var(--text-muted)' }}>
                              #{b.rank}
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {b.name}
                                </span>
                                {b.isSupraregional && (
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
                                    style={{
                                      backgroundColor: `color-mix(in srgb, ${badge.color} 15%, transparent)`,
                                      color: badge.color,
                                    }}
                                  >
                                    {badge.label}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {b.ort}
                              </div>
                            </td>
                            <td className="font-mono-num px-3 py-2 text-right font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {formatMetricValue(b.bilanzsummeMio, 'mio_eur', true)}
                            </td>
                            <td className="font-mono-num px-3 py-2 text-right" style={{ color: 'var(--text-secondary)' }}>
                              {formatMetricValue(b.einlagenMio, 'mio_eur', true)}
                            </td>
                            <td className="font-mono-num px-3 py-2 text-right" style={{ color: 'var(--text-secondary)' }}>
                              {formatMetricValue(b.krediteMio, 'mio_eur', true)}
                            </td>
                            <td className="font-mono-num px-3 py-2 text-right" style={{ color: 'var(--text-secondary)' }}>
                              {formatMetricValue(b.loanToDepositRatio, 'percent', true)}
                            </td>
                            <td
                              className="font-mono-num px-3 py-2 text-right"
                              style={{ color: 'var(--text-secondary)' }}
                              title={bc ? `${bc.source}` : undefined}
                            >
                              {bc ? bc.memberCount : ''}
                            </td>
                            <td
                              className="font-mono-num px-3 py-2 text-right"
                              style={{ color: 'var(--text-primary)' }}
                              title={bc ? `${formatInteger(bc.totalEur)} € · ${bc.source}` : undefined}
                            >
                              {bc ? (
                                <div>
                                  <div className="font-semibold">{formatEurCompact(bc.totalEur)}</div>
                                  {bc.reportYear !== selectedYear && (
                                    <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                                      GJ {bc.reportYear}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                ''
                              )}
                            </td>
                            <td
                              className="font-mono-num px-3 py-2 text-right font-semibold"
                              style={{ color: 'var(--accent-primary)' }}
                              title={bc && bc.avgPerMemberEur ? `${formatInteger(bc.avgPerMemberEur)} € Ø · ${bc.source}` : undefined}
                            >
                              {bc ? formatEurCompact(bc.avgPerMemberEur) : ''}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <p className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                  Zusatzinfo Vorstandsvergütung: Ausgewiesen werden ausschließlich öffentlich in Geschäfts- bzw. Offenlegungsberichten publizierte Gesamtbezüge des Vorstands. Leere Felder bedeuten, dass das Institut keine Vorstandsbezüge öffentlich ausweist (häufig Schutzklausel nach § 286 Abs. 4 HGB) bzw. kein veröffentlichter Wert vorliegt.
                </p>
              </section>
            </>
          )}

          {/* Aggregated GuV & Profit Benchmark Context (Regionalverband + Bund) */}
          {nationalBenchmark && (
            <section
              className="rounded-xl border p-4"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent-gold) 5%, var(--bg-surface-alt))',
                borderColor: 'color-mix(in srgb, var(--accent-gold) 28%, var(--border-subtle))',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                    GuV- &amp; Ertrags-Benchmark (Bund {selectedYear}{matchingRegional ? ' · Regionalverband' : ''})
                  </h3>
                </div>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  GuV-Kennzahlen werden vom BVR aggregiert veröffentlicht
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border p-2.5" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Zinsüberschuss (DE)</div>
                  <div className="font-mono-num mt-0.5 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {formatMetricValue(nationalBenchmark.zinsueberschussMio, 'mio_eur', true)}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Provisionsüberschuss (DE)</div>
                  <div className="font-mono-num mt-0.5 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {formatMetricValue(nationalBenchmark.provisionsueberschussMio, 'mio_eur', true)}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Gewinn vor Steuern (DE)</div>
                  <div className="font-mono-num mt-0.5 text-sm font-bold" style={{ color: 'var(--accent-emerald)' }}>
                    {formatMetricValue(nationalBenchmark.jahresueberschussVorSteuernMio, 'mio_eur', true)}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Cost-Income-Ratio (DE)</div>
                  <div className="font-mono-num mt-0.5 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {formatMetricValue(nationalBenchmark.cirPct, 'percent', true)}
                  </div>
                </div>
              </div>

              {matchingRegional && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    <strong>Regionalverband ({matchingRegional.name}):</strong> Bilanzsumme {matchingRegional.bilanzsummeMrd.toFixed(1).replace('.', ',')} Mrd. € ({matchingRegional.year})
                    {matchingRegional.zinsueberschussMio && ` · Zinsüberschuss ${formatMetricValue(matchingRegional.zinsueberschussMio, 'mio_eur', true)}`}
                    {matchingRegional.jahresueberschussNachSteuernMio && ` · Gewinn nach Steuern ${formatMetricValue(matchingRegional.jahresueberschussNachSteuernMio, 'mio_eur', true)}`}
                  </span>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
