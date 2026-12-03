import { useEffect, useMemo, useState } from 'react';
import { Loader2, AlertTriangle, SlidersHorizontal, ChevronDown, ChevronUp } from 'lucide-react';
import { useAtlasData } from './hooks/useAtlasData';
import { DistrictRecord, METRIC_MAP, MetricKey } from './types/metrics';
import { buildColorScale } from './utils/colorScale';
import { alignDomainToStep, formatInteger, formatMetricValue, getMetricStep } from './utils/format';
import { Granularity, HeaderBar } from './components/HeaderBar';
import { FilterSidebar } from './components/FilterSidebar';
import { GermanyMap } from './components/GermanyMap';
import { DistrictPopup } from './components/DistrictPopup';
import { BenchmarksModal } from './components/BenchmarksModal';

export default function App() {
  const { dataset, kreiseGeo, laenderGeo, loading, error } = useAtlasData();

  // Default to Executive Light Theme as chosen by user
  const [isDark, setIsDark] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number>(2025);
  const [granularity, setGranularity] = useState<Granularity>('kreise');
  const [selectedMetricId, setSelectedMetricId] = useState<MetricKey>('bilanzsummeMio');
  const [includeSpecialBanks, setIncludeSpecialBanks] = useState<boolean>(true);
  const [selectedDistrictId, setSelectedDistrictId] = useState<string | null>(null);
  const [showBenchmarks, setShowBenchmarks] = useState<boolean>(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);

  // Sync dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Ensure selectedYear initializes to dataset.latestYear once loaded
  useEffect(() => {
    if (dataset && !dataset.years.includes(selectedYear)) {
      setSelectedYear(dataset.latestYear);
    }
  }, [dataset, selectedYear]);

  const selectedMetric = METRIC_MAP[selectedMetricId];

  const activeDistricts: Record<string, DistrictRecord> = useMemo(() => {
    if (!dataset) return {};
    return granularity === 'kreise' ? dataset.kreise : dataset.laender;
  }, [dataset, granularity]);

  const activeGeo = granularity === 'kreise' ? kreiseGeo : laenderGeo;
  const stateOverlayGeo = granularity === 'kreise' ? laenderGeo : null;

  // Compute all non-null values for active metric + year + granularity
  const { allValues, domainMin, domainMax, sliderStep } = useMemo(() => {
    const ys = String(selectedYear);
    const vals: number[] = [];
    for (const d of Object.values(activeDistricts)) {
      const m = includeSpecialBanks ? d.history[ys] : d.historyExclSpecial[ys];
      if (m && m.bankCount > 0) {
        const v = m[selectedMetricId];
        if (v !== null && v !== undefined && !Number.isNaN(v)) {
          vals.push(v);
        }
      }
    }
    if (vals.length === 0) {
      return { allValues: [], domainMin: 0, domainMax: 100, sliderStep: 1 };
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const step = getMetricStep(METRIC_MAP[selectedMetricId], rawMin, rawMax);
    const [min, max] = alignDomainToStep(rawMin, rawMax, step);
    return { allValues: vals, domainMin: min, domainMax: max, sliderStep: step };
  }, [activeDistricts, selectedYear, selectedMetricId, includeSpecialBanks]);

  // Dual-thumb range filter state (resets cleanly when metric, granularity, or special-bank filter changes)
  const [rangeFilter, setRangeFilter] = useState<[number, number]>([0, 100]);

  useEffect(() => {
    setRangeFilter([domainMin, domainMax]);
  }, [domainMin, domainMax, selectedMetricId, granularity, includeSpecialBanks]);

  const isRangeActive =
    domainMax > domainMin &&
    (rangeFilter[0] > domainMin + 0.001 || rangeFilter[1] < domainMax - 0.001);

  const colorScale = useMemo(
    () => buildColorScale(allValues, selectedMetric.colorScheme, isDark),
    [allValues, selectedMetric.colorScheme, isDark]
  );

  // Districts currently matching the range filter
  const matchedDistricts = useMemo(() => {
    const ys = String(selectedYear);
    const out: Array<{ district: DistrictRecord; value: number }> = [];
    for (const d of Object.values(activeDistricts)) {
      const m = includeSpecialBanks ? d.history[ys] : d.historyExclSpecial[ys];
      if (m && m.bankCount > 0) {
        const v = m[selectedMetricId];
        if (
          v !== null &&
          v !== undefined &&
          !Number.isNaN(v) &&
          v >= rangeFilter[0] - 1e-6 &&
          v <= rangeFilter[1] + 1e-6
        ) {
          out.push({ district: d, value: v });
        }
      }
    }
    return out;
  }, [activeDistricts, selectedYear, selectedMetricId, includeSpecialBanks, rangeFilter]);

  // National summary KPIs for the top strip
  const nationalTotals = useMemo(() => {
    const ys = String(selectedYear);
    let bs = 0;
    let ein = 0;
    let kred = 0;
    let banks = 0;
    for (const d of Object.values(activeDistricts)) {
      const m = includeSpecialBanks ? d.history[ys] : d.historyExclSpecial[ys];
      if (m) {
        bs += m.bilanzsummeMio;
        ein += m.einlagenMio;
        kred += m.krediteMio;
        banks += m.bankCount;
      }
    }
    return { bs, ein, kred, banks };
  }, [activeDistricts, selectedYear, includeSpecialBanks]);

  // Clear selected district when switching between Kreise and Bundesländer
  const handleChangeGranularity = (g: Granularity) => {
    setGranularity(g);
    setSelectedDistrictId(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin" style={{ color: 'var(--accent-primary)' }} />
        <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
          Lade BVR-Finanzdaten &amp; amtliche Deutschlandkarte...
        </p>
      </div>
    );
  }

  if (error || !dataset || !activeGeo) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="h-8 w-8" style={{ color: 'var(--accent-crimson)' }} />
        <h2 className="text-base font-bold">Daten konnten nicht geladen werden</h2>
        <p className="max-w-md text-xs" style={{ color: 'var(--text-muted)' }}>
          {error ?? 'Unbekannter Fehler beim Laden der Datensätze.'}
        </p>
      </div>
    );
  }

  const selectedDistrict = selectedDistrictId ? activeDistricts[selectedDistrictId] ?? null : null;
  const nationalAvgTable =
    granularity === 'kreise'
      ? includeSpecialBanks
        ? dataset.nationalAverages.kreise
        : dataset.nationalAverages.kreiseExclSpecial
      : includeSpecialBanks
      ? dataset.nationalAverages.laender
      : dataset.nationalAverages.laenderExclSpecial;

  const yearBenchmark = dataset.benchmarks.nationalByYear[String(selectedYear)];
  const isPreliminary = Boolean(yearBenchmark?.source?.includes('vorläufig'));

  // Die Summen stammen aus der BVR-Einzelbankliste, die BAG Hamm und TeamBank nicht enthält –
  // daher liegen sie leicht unter den offiziellen BVR-Gesamtwerten.
  const summaryTooltip = [
    'Summe aller Institute der BVR-Einzelbankliste (Zuordnung nach Hauptsitz), ohne BAG Hamm und TeamBank.',
    yearBenchmark?.bilanzsummeMioOfficial
      ? `Offizielle BVR-Gesamtbilanzsumme ${selectedYear}: ${formatMetricValue(yearBenchmark.bilanzsummeMioOfficial, 'mio_eur', true)}` +
        (yearBenchmark.bankCountOfficial ? ` bei ${formatInteger(yearBenchmark.bankCountOfficial)} Instituten.` : '.')
      : '',
    includeSpecialBanks ? '' : 'Überregionale Institute (apoBank, BBBank, Sparda-, PSD- und Spezialbanken) sind ausgeblendet.',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className="flex min-h-screen flex-col md:h-screen md:overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <HeaderBar
        years={dataset.years}
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        granularity={granularity}
        onChangeGranularity={handleChangeGranularity}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        districts={activeDistricts}
        onSelectDistrictFromSearch={(id) => setSelectedDistrictId(id)}
        onOpenBenchmarks={() => setShowBenchmarks(true)}
      />

      {/* Executive Summary Strip */}
      <div
        className="border-b px-4 py-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1" title={summaryTooltip}>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>
                Bilanzsumme ({selectedYear}{includeSpecialBanks ? '' : ', ohne überregionale Institute'}):{' '}
              </span>
              <strong className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                {formatMetricValue(nationalTotals.bs, 'mio_eur', true)}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Einlagen: </span>
              <strong className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                {formatMetricValue(nationalTotals.ein, 'mio_eur', true)}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Kredite: </span>
              <strong className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                {formatMetricValue(nationalTotals.kred, 'mio_eur', true)}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>VR-Banken: </span>
              <strong className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                {formatInteger(nationalTotals.banks)}
              </strong>
            </div>
          </div>

          {yearBenchmark && (
            <div
              className="hidden items-center gap-x-5 xl:flex"
              title={`Bundesweite GuV-Werte laut BVR (${yearBenchmark.source ?? 'BVR'}). CIR = Verwaltungsaufwand ÷ (Zins- + Provisionsüberschuss).`}
            >
              <div>
                <span style={{ color: 'var(--text-muted)' }}>
                  BVR{isPreliminary ? ' (vorläufig)' : ''} Zinsüberschuss:{' '}
                </span>
                <strong className="font-mono-num" style={{ color: 'var(--accent-primary)' }}>
                  {formatMetricValue(yearBenchmark.zinsueberschussMio, 'mio_eur', true)}
                </strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Gewinn v. St.: </span>
                <strong className="font-mono-num" style={{ color: 'var(--accent-emerald)' }}>
                  {formatMetricValue(yearBenchmark.jahresueberschussVorSteuernMio, 'mio_eur', true)}
                </strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>CIR: </span>
                <strong className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                  {formatMetricValue(yearBenchmark.cirPct, 'percent', true)}
                </strong>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Bar (collapsible on smartphones so map is immediately visible) */}
      <div
        className="flex items-center justify-between border-b px-4 py-2 md:hidden"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="min-w-0 text-xs">
          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            {selectedMetric.shortLabel}
          </span>
          <span className="font-mono-num ml-2" style={{ color: 'var(--text-muted)' }}>
            {matchedDistricts.length} / {allValues.length} Bezirke
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileFiltersOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold"
          style={{
            backgroundColor: mobileFiltersOpen ? 'var(--accent-primary)' : 'var(--bg-surface)',
            borderColor: mobileFiltersOpen ? 'var(--accent-primary)' : 'var(--border-strong)',
            color: mobileFiltersOpen ? '#ffffff' : 'var(--text-primary)',
          }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>Filter &amp; Slider</span>
          {mobileFiltersOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Main Split Workspace: Left Controls + Right Interactive Germany Map */}
      <main className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1 flex-col md:flex-row">
        <div className={mobileFiltersOpen ? 'block md:flex' : 'hidden md:flex'}>
          <FilterSidebar
            selectedMetric={selectedMetric}
            onSelectMetric={setSelectedMetricId}
            domainMin={domainMin}
            domainMax={domainMax}
            step={sliderStep}
            range={rangeFilter}
            onChangeRange={setRangeFilter}
            onResetRange={() => setRangeFilter([domainMin, domainMax])}
            includeSpecialBanks={includeSpecialBanks}
            onToggleSpecialBanks={setIncludeSpecialBanks}
            colorScale={colorScale}
            allValues={allValues}
            matchedDistricts={matchedDistricts}
            totalWithData={allValues.length}
            totalDistricts={Object.keys(activeDistricts).length}
            onSelectDistrict={(id) => {
              setSelectedDistrictId(id);
              setMobileFiltersOpen(false);
            }}
          />
        </div>

        <GermanyMap
          geoData={activeGeo}
          stateOverlayGeo={stateOverlayGeo}
          districts={activeDistricts}
          selectedYear={selectedYear}
          selectedMetric={selectedMetric}
          includeSpecialBanks={includeSpecialBanks}
          rangeFilter={rangeFilter}
          isRangeActive={isRangeActive}
          colorScale={colorScale}
          selectedDistrictId={selectedDistrictId}
          onSelectDistrict={setSelectedDistrictId}
          isDark={isDark}
        />
      </main>

      {/* Compact Legal & Open-Data Attribution Footer */}
      <footer
        className="border-t px-4 py-1.5 text-[10px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-muted)',
        }}
      >
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
          <span>
            Inoffizielle Datenvisualisierung · Finanzdaten: BVR (2018–2025)
          </span>
          <span>
            Geodaten: © GeoBasis-DE / BKG VG2500 (dl-de/by-2-0) · Orte: GeoNames (CC BY 4.0) · Einwohner: Wikidata (CC0)
          </span>
        </div>
      </footer>

      {/* District Dossier Popup */}
      {selectedDistrict && (
        <DistrictPopup
          district={selectedDistrict}
          years={dataset.years}
          selectedYear={selectedYear}
          onSelectYear={setSelectedYear}
          includeSpecialBanks={includeSpecialBanks}
          nationalAveragesByYear={nationalAvgTable}
          nationalBenchmark={yearBenchmark}
          regionalBenchmarks={dataset.benchmarks.regionalBenchmarks}
          initialMetricId={selectedMetricId}
          onClose={() => setSelectedDistrictId(null)}
          isDark={isDark}
        />
      )}

      {/* BVR GuV & Profit Benchmarks Modal */}
      {showBenchmarks && (
        <BenchmarksModal
          nationalByYear={dataset.benchmarks.nationalByYear}
          capital2025={dataset.benchmarks.capital2025}
          regionalBenchmarks={dataset.benchmarks.regionalBenchmarks}
          boardCompensationSummary={dataset.benchmarks.boardCompensationSummary}
          onClose={() => setShowBenchmarks(false)}
          isDark={isDark}
        />
      )}
    </div>
  );
}
