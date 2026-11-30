import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Map as MapIcon,
  Moon,
  Search,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { DistrictRecord } from '../types/metrics';

export type Granularity = 'kreise' | 'laender';

interface HeaderBarProps {
  years: number[];
  selectedYear: number;
  onSelectYear: (year: number) => void;
  granularity: Granularity;
  onChangeGranularity: (g: Granularity) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  districts: Record<string, DistrictRecord>;
  onSelectDistrictFromSearch: (districtId: string) => void;
  onOpenBenchmarks: () => void;
}

interface SearchHit {
  districtId: string;
  title: string;
  subtitle: string;
  kind: 'district' | 'bank';
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  years,
  selectedYear,
  onSelectYear,
  granularity,
  onChangeGranularity,
  isDark,
  onToggleTheme,
  districts,
  onSelectDistrictFromSearch,
  onOpenBenchmarks,
}) => {
  const [query, setQuery] = useState('');
  const [openSearch, setOpenSearch] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setOpenSearch(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const searchResults = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: SearchHit[] = [];
    const ys = String(selectedYear);

    for (const d of Object.values(districts)) {
      if (d.name.toLowerCase().includes(q) || d.stateName.toLowerCase().includes(q)) {
        hits.push({
          districtId: d.id,
          title: d.name,
          subtitle: `${d.type} · ${d.stateName}`,
          kind: 'district',
        });
      }
      const banks = d.banksByYear[ys] ?? [];
      for (const b of banks) {
        if (b.name.toLowerCase().includes(q) || b.ort.toLowerCase().includes(q)) {
          hits.push({
            districtId: d.id,
            title: b.name,
            subtitle: `${b.ort} · ${d.name} (Rang #${b.rank})`,
            kind: 'bank',
          });
        }
      }
      if (hits.length >= 16) break;
    }
    return hits.slice(0, 12);
  }, [query, districts, selectedYear]);

  const yearIdx = years.indexOf(selectedYear);
  const canPrev = yearIdx > 0;
  const canNext = yearIdx >= 0 && yearIdx < years.length - 1;

  return (
    <header
      className="sticky top-0 z-30 border-b px-4 py-2.5 backdrop-blur-md transition-colors"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 94%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-lg shadow-sm"
            style={{
              background: 'linear-gradient(135deg, #0b2554 0%, #1d4ed8 100%)',
              color: '#ffffff',
            }}
          >
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight sm:text-base" style={{ color: 'var(--text-primary)' }}>
                VR-Banken Atlas Deutschland
              </h1>
              <span
                className="hidden rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider sm:inline-block"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--accent-gold) 15%, transparent)',
                  color: 'var(--accent-gold)',
                }}
              >
                BVR Research
              </span>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Genossenschaftliche Finanzkennzahlen · 2018–{years[years.length - 1]}
            </p>
          </div>
        </div>

        {/* Center: Year Selector */}
        <div
          className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border p-1"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            disabled={!canPrev}
            onClick={() => canPrev && onSelectYear(years[yearIdx - 1])}
            title="Vorheriges Jahr"
            className="rounded p-1 transition hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-0.5">
            {years.map((yr) => {
              const active = yr === selectedYear;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => onSelectYear(yr)}
                  className="font-mono-num rounded-md px-2 py-1 text-xs font-medium transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                    boxShadow: active ? '0 1px 3px rgba(11,31,58,0.2)' : 'none',
                  }}
                >
                  {yr}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={!canNext}
            onClick={() => canNext && onSelectYear(years[yearIdx + 1])}
            title="Nächstes Jahr"
            className="rounded p-1 transition hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Right Controls: Granularity, Search, GuV Benchmarks, Theme */}
        <div className="flex items-center gap-2">
          {/* Map Granularity Toggle */}
          <div
            className="flex items-center rounded-lg border p-0.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => onChangeGranularity('kreise')}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition"
              style={{
                backgroundColor: granularity === 'kreise' ? 'var(--bg-surface)' : 'transparent',
                color: granularity === 'kreise' ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: granularity === 'kreise' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>Landkreise</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeGranularity('laender')}
              className="rounded-md px-2.5 py-1 font-medium transition"
              style={{
                backgroundColor: granularity === 'laender' ? 'var(--bg-surface)' : 'transparent',
                color: granularity === 'laender' ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: granularity === 'laender' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Bundesländer
            </button>
          </div>

          {/* Search */}
          <div ref={searchRef} className="relative flex-1 sm:flex-none">
            <div
              className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={query}
                onFocus={() => setOpenSearch(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpenSearch(true);
                }}
                placeholder="Bezirk oder VR-Bank..."
                className="w-full min-w-[120px] bg-transparent outline-none sm:w-44 lg:w-56"
                style={{ color: 'var(--text-primary)' }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="opacity-60 hover:opacity-100"
                  aria-label="Suche leeren"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {openSearch && searchResults.length > 0 && (
              <div
                className="absolute right-0 mt-1.5 max-h-80 w-80 overflow-y-auto rounded-xl border p-1.5 shadow-xl"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                {searchResults.map((hit, i) => (
                  <button
                    key={`${hit.districtId}-${i}`}
                    type="button"
                    onClick={() => {
                      onSelectDistrictFromSearch(hit.districtId);
                      setOpenSearch(false);
                      setQuery('');
                    }}
                    className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-blue-500/10"
                  >
                    {hit.kind === 'bank' ? (
                      <Building2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                    ) : (
                      <MapIcon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {hit.title}
                      </div>
                      <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {hit.subtitle}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* GuV Benchmarks Button */}
          <button
            type="button"
            onClick={onOpenBenchmarks}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition hover:opacity-90"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 10%, var(--bg-surface))',
              borderColor: 'color-mix(in srgb, var(--accent-primary) 30%, var(--border-subtle))',
              color: 'var(--accent-primary)',
            }}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">GuV &amp; Gewinn-Benchmarks</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Zu hellem Executive-Theme wechseln' : 'Zu dunklem Institutional-Theme wechseln'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border transition hover:bg-black/5 dark:hover:bg-white/10"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
