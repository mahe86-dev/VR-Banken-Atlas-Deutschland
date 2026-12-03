import React, { useEffect, useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ShieldCheck, TrendingUp, Users, X } from 'lucide-react';
import {
  BoardCompensationSummaryRow,
  CapitalBenchmark,
  NationalYearBenchmark,
  RegionalBenchmark,
} from '../types/metrics';
import { formatEurCompact, formatInteger, formatMetricValue } from '../utils/format';

interface BenchmarksModalProps {
  nationalByYear: Record<string, NationalYearBenchmark>;
  capital2025: CapitalBenchmark;
  regionalBenchmarks: RegionalBenchmark[];
  boardCompensationSummary?: BoardCompensationSummaryRow[];
  onClose: () => void;
  isDark: boolean;
}

export const BenchmarksModal: React.FC<BenchmarksModalProps> = ({
  nationalByYear,
  capital2025,
  regionalBenchmarks,
  boardCompensationSummary = [],
  onClose,
  isDark,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const series = useMemo(
    () =>
      Object.values(nationalByYear)
        .sort((a, b) => a.year - b.year)
        .map((row) => ({
          year: row.year,
          zinsMrd: row.zinsueberschussMio ? Number((row.zinsueberschussMio / 1000).toFixed(2)) : null,
          provisionMrd: row.provisionsueberschussMio ? Number((row.provisionsueberschussMio / 1000).toFixed(2)) : null,
          gewinnVorSteuernMrd: row.jahresueberschussVorSteuernMio
            ? Number((row.jahresueberschussVorSteuernMio / 1000).toFixed(2))
            : null,
          cirPct: row.cirPct ?? null,
          mitgliederMio: row.mitglieder ? Number((row.mitglieder / 1e6).toFixed(2)) : null,
          bankstellen: row.bankstellen ?? null,
          mitarbeiter: row.mitarbeiter ?? null,
        })),
    [nationalByYear]
  );

  // Neuestes Berichtsjahr dynamisch bestimmen (nicht fest „2025“)
  const latest = useMemo(() => {
    const rows = Object.values(nationalByYear);
    return rows.length ? rows.reduce((a, b) => (b.year > a.year ? b : a)) : undefined;
  }, [nationalByYear]);
  const latestYear = latest?.year;
  const isPreliminary = Boolean(latest?.source?.includes('vorläufig'));
  const yearLabel = latestYear ? `${latestYear}${isPreliminary ? ' (vorläufig)' : ''}` : '';
  const firstYear = series[0]?.year;
  const yearSpan = firstYear && latestYear ? `${firstYear}–${latestYear}` : '';
  // CIR-Achse: Bereich aus den Daten, auf gerade Prozentwerte gerundet, Ticks in 2er-Schritten
  const cirAxis = useMemo(() => {
    const vals = series.map((p) => p.cirPct).filter((v): v is number => v !== null);
    if (vals.length === 0) return { domain: [0, 100] as [number, number], ticks: undefined };
    const lo = Math.floor((Math.min(...vals) - 1) / 2) * 2;
    const hi = Math.ceil((Math.max(...vals) + 1) / 2) * 2;
    const ticks: number[] = [];
    for (let t = lo; t <= hi; t += 2) ticks.push(t);
    return { domain: [lo, hi] as [number, number], ticks };
  }, [series]);
  const formatPctDbs = (v: number | undefined) =>
    v === undefined ? null : `${v.toFixed(2).replace('.', ',')} % der DBS`;
  const gridColor = isDark ? '#1e3150' : '#e2e8f0';
  const axisColor = isDark ? '#8aa0be' : '#64748b';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <TrendingUp className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
            <div>
              <h2 className="text-base font-bold sm:text-lg" style={{ color: 'var(--text-primary)' }}>
                GuV-, Gewinn- &amp; Struktur-Benchmarks (BVR Gesamtmarkt)
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Vom BVR veröffentlichte aggregierte Ertrags- und Strukturdaten der Genossenschaftsbanken ({yearSpan});
                Kapitalquoten: Genossenschaftliche FinanzGruppe (konsolidiert)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Benchmarks schließen"
            className="flex h-8 w-8 items-center justify-center rounded-lg border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Headline KPI Cards (2025) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Zinsüberschuss {yearLabel}</div>
              <div className="font-mono-num mt-1 text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                {formatMetricValue(latest?.zinsueberschussMio, 'mio_eur', true)}
              </div>
              {formatPctDbs(latest?.zinsueberschussPctDbs) && (
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }} title="DBS = durchschnittliche Bilanzsumme">
                  {formatPctDbs(latest?.zinsueberschussPctDbs)}
                </div>
              )}
            </div>
            <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Provisionsüberschuss {yearLabel}</div>
              <div className="font-mono-num mt-1 text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                {formatMetricValue(latest?.provisionsueberschussMio, 'mio_eur', true)}
              </div>
              {formatPctDbs(latest?.provisionsueberschussPctDbs) && (
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }} title="DBS = durchschnittliche Bilanzsumme">
                  {formatPctDbs(latest?.provisionsueberschussPctDbs)}
                </div>
              )}
            </div>
            <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Jahresüberschuss v. St. {latestYear}</div>
              <div className="font-mono-num mt-1 text-lg font-bold" style={{ color: 'var(--accent-emerald)' }}>
                {formatMetricValue(latest?.jahresueberschussVorSteuernMio, 'mio_eur', true)}
              </div>
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Nach Steuern: {formatMetricValue(latest?.jahresueberschussNachSteuernMio, 'mio_eur', true)}
              </div>
            </div>
            <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                Harte Kernkapitalquote
              </div>
              <div className="font-mono-num mt-1 text-lg font-bold" style={{ color: 'var(--accent-primary)' }}>
                {formatMetricValue(capital2025.cet1RatioPct, 'percent', true)}
              </div>
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }} title={capital2025.source}>
                FinanzGruppe konsolidiert · Eigenmittel {formatMetricValue(capital2025.eigenmittelMio, 'mio_eur', true)}
              </div>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* GuV Bar Chart */}
            <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Ertragsentwicklung {yearSpan} (Mrd. €)
              </h3>
              <div className="mt-3 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={series} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} unit=" Mrd" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#162540' : '#ffffff',
                        borderColor: isDark ? '#2d4670' : '#cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="zinsMrd" name="Zinsüberschuss" fill={isDark ? '#4c8bf5' : '#0d3b86'} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="provisionMrd" name="Provision" fill={isDark ? '#22c593' : '#0d7a5f'} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="gewinnVorSteuernMrd" name="Gewinn v. St." fill={isDark ? '#e0b341' : '#b4821a'} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* CIR & Consolidation Chart */}
            <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Effizienz: Cost-Income-Ratio (%) {yearSpan}
              </h3>
              <p className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Verwaltungsaufwand ÷ (Zins- + Provisionsüberschuss), alle Jahre einheitlich berechnet
              </p>
              <div className="mt-3 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series} margin={{ top: 6, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      domain={cirAxis.domain}
                      ticks={cirAxis.ticks}
                      allowDecimals={false}
                      tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#162540' : '#ffffff',
                        borderColor: isDark ? '#2d4670' : '#cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="cirPct"
                      name="Cost-Income-Ratio (%)"
                      stroke={isDark ? '#e0b341' : '#b4821a'}
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Structure Bar (Members, Employees, Branches) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex items-center gap-3 rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <Users className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Mitglieder ({latestYear})</div>
                <div className="font-mono-num text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {formatInteger(latest?.mitglieder)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <Users className="h-5 w-5" style={{ color: 'var(--accent-emerald)' }} />
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Beschäftigte ({latestYear})</div>
                <div className="font-mono-num text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {formatInteger(latest?.mitarbeiter)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
              <ShieldCheck className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Bankstellen ({latestYear})</div>
                <div className="font-mono-num text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {formatInteger(latest?.bankstellen)}
                </div>
              </div>
            </div>
          </div>

          {/* Regionalverbände Table */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Regionalverbands-Benchmarks
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {regionalBenchmarks.map((rb) => (
                <div
                  key={rb.id}
                  className="rounded-xl border p-3"
                  style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {rb.name} <span className="font-normal" style={{ color: 'var(--text-muted)' }}>({rb.year})</span>
                  </div>
                  <div className="font-mono-num mt-1.5 text-sm font-bold" style={{ color: 'var(--accent-primary)' }}>
                    {rb.bilanzsummeMrd.toFixed(1).replace('.', ',')} Mrd. € Bilanzsumme
                  </div>
                  {rb.zinsueberschussMio && (
                    <div className="font-mono-num mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Zinsüberschuss: {formatMetricValue(rb.zinsueberschussMio, 'mio_eur', true)}
                    </div>
                  )}
                  {rb.jahresueberschussNachSteuernMio && (
                    <div className="font-mono-num mt-0.5 text-xs" style={{ color: 'var(--accent-emerald)' }}>
                      Gewinn n. St.: {formatMetricValue(rb.jahresueberschussNachSteuernMio, 'mio_eur', true)}
                    </div>
                  )}
                  <div className="mt-1.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {rb.note}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Published Board Compensation Overview (Selection of Major VR-Banken) */}
          {boardCompensationSummary.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Veröffentlichte Vorstandsvergütungen (Auswahl großer VR-Banken)
                </h3>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Nur Institute mit publizierten Angaben (ohne § 286 Abs. 4 HGB Verzicht)
                </span>
              </div>
              <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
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
                      <th className="px-3 py-2">Institut &amp; Ort</th>
                      <th className="px-3 py-2 text-right">GJ</th>
                      <th className="px-3 py-2 text-right">Vorstände</th>
                      <th className="px-3 py-2 text-right">Vorstand ges.</th>
                      <th className="px-3 py-2 text-right">Ø / Vorstand</th>
                    </tr>
                  </thead>
                  <tbody>
                    {boardCompensationSummary.map((row) => (
                      <tr
                        key={row.name}
                        className="border-b last:border-b-0"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <td className="px-3 py-2">
                          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {row.name}
                          </div>
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {row.ort} · {row.source}
                          </div>
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right" style={{ color: 'var(--text-muted)' }}>
                          {row.reportYear}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right" style={{ color: 'var(--text-secondary)' }}>
                          {row.memberCount}
                        </td>
                        <td
                          className="font-mono-num px-3 py-2 text-right font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                          title={`${formatInteger(row.totalEur)} €`}
                        >
                          {formatEurCompact(row.totalEur)}
                        </td>
                        <td
                          className="font-mono-num px-3 py-2 text-right font-bold"
                          style={{ color: 'var(--accent-primary)' }}
                          title={row.avgPerMemberEur ? `${formatInteger(row.avgPerMemberEur)} €` : undefined}
                        >
                          {formatEurCompact(row.avgPerMemberEur)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
