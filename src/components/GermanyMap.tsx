import React, { useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { zoom, zoomIdentity } from 'd3-zoom';
import { select } from 'd3-selection';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { DistrictRecord, MetricDefinition, YearMetrics } from '../types/metrics';
import { ColorScaleResult } from '../utils/colorScale';
import { GermanyGeoJSON } from '../hooks/useAtlasData';
import { formatMetricValue, formatSignedPercent } from '../utils/format';

interface GermanyMapProps {
  geoData: GermanyGeoJSON;
  stateOverlayGeo: GermanyGeoJSON | null;
  districts: Record<string, DistrictRecord>;
  selectedYear: number;
  selectedMetric: MetricDefinition;
  includeSpecialBanks: boolean;
  rangeFilter: [number, number];
  isRangeActive: boolean;
  colorScale: ColorScaleResult;
  selectedDistrictId: string | null;
  onSelectDistrict: (id: string) => void;
  isDark: boolean;
}

const VIEW_WIDTH = 720;
const VIEW_HEIGHT = 860;

interface FeaturePath {
  id: string;
  name: string;
  type: string;
  stateName: string;
  d: string;
}

interface ChoroplethLayerProps {
  featurePaths: FeaturePath[];
  districts: Record<string, DistrictRecord>;
  ys: string;
  metricId: MetricDefinition['id'];
  includeSpecialBanks: boolean;
  rangeFilter: [number, number];
  isRangeActive: boolean;
  colorScale: ColorScaleResult;
  emptyFill: string;
  mutedFill: string;
  onHover: React.Dispatch<React.SetStateAction<string | null>>;
  onSelectDistrict: (id: string) => void;
}

/**
 * Flächen-Layer der Karte (bis zu 400 Pfade). Als React.memo ausgelagert, damit Mausbewegungen
 * (Tooltip-Position, Hover-Rahmen) und Zoom (Strichstärke wird vom Eltern-<g> geerbt) die Pfade
 * nicht jedes Mal neu rendern.
 */
const ChoroplethLayer = React.memo(function ChoroplethLayer({
  featurePaths,
  districts,
  ys,
  metricId,
  includeSpecialBanks,
  rangeFilter,
  isRangeActive,
  colorScale,
  emptyFill,
  mutedFill,
  onHover,
  onSelectDistrict,
}: ChoroplethLayerProps) {
  return (
    <>
      {featurePaths.map((feat) => {
        const dist = districts[feat.id];
        const metrics = dist ? (includeSpecialBanks ? dist.history[ys] : dist.historyExclSpecial[ys]) : undefined;
        const hasBank = Boolean(metrics && metrics.bankCount > 0);
        const rawVal = hasBank && metrics ? metrics[metricId] : null;
        const hasMetricVal = rawVal !== null && rawVal !== undefined && !Number.isNaN(rawVal);

        const inRange = hasMetricVal && rawVal >= rangeFilter[0] - 1e-6 && rawVal <= rangeFilter[1] + 1e-6;

        let fill = emptyFill;
        let fillOpacity = 1;

        if (hasMetricVal) {
          if (!isRangeActive || inRange) {
            fill = colorScale.getColor(rawVal);
          } else {
            fill = mutedFill;
            fillOpacity = 0.45;
          }
        }

        return (
          <path
            key={feat.id}
            d={feat.d}
            fill={fill}
            fillOpacity={fillOpacity}
            className="cursor-pointer transition-[fill,fill-opacity] duration-150"
            onMouseEnter={() => onHover(feat.id)}
            onMouseLeave={() => onHover((prev) => (prev === feat.id ? null : prev))}
            onClick={(e) => {
              e.stopPropagation();
              onSelectDistrict(feat.id);
            }}
          />
        );
      })}
    </>
  );
});

export const GermanyMap: React.FC<GermanyMapProps> = ({
  geoData,
  stateOverlayGeo,
  districts,
  selectedYear,
  selectedMetric,
  includeSpecialBanks,
  rangeFilter,
  isRangeActive,
  colorScale,
  selectedDistrictId,
  onSelectDistrict,
  isDark,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomBehaviorRef = useRef<ReturnType<typeof zoom<SVGSVGElement, unknown>> | null>(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const ys = String(selectedYear);

  // Build crisp Mercator projection fitted to Germany
  const { pathGenerator, featurePaths, statePaths } = useMemo(() => {
    const projection = geoMercator().fitExtent(
      [
        [24, 24],
        [VIEW_WIDTH - 24, VIEW_HEIGHT - 24],
      ],
      geoData
    );
    const pg = geoPath(projection);
    const fPaths: FeaturePath[] = geoData.features.map((f) => ({
      id: f.properties.id,
      name: f.properties.name,
      type: f.properties.type,
      stateName: f.properties.stateName,
      d: pg(f) ?? '',
    }));
    const sPaths = stateOverlayGeo
      ? stateOverlayGeo.features.map((f) => ({
          id: f.properties.id,
          d: pg(f) ?? '',
        }))
      : [];
    return { pathGenerator: pg, featurePaths: fPaths, statePaths: sPaths };
  }, [geoData, stateOverlayGeo]);

  // Keep reference used cleanly
  void pathGenerator;

  // Compute rank lookup for hovered tooltip
  const rankMap = useMemo(() => {
    const scored: Array<{ id: string; val: number }> = [];
    for (const d of Object.values(districts)) {
      const m = (includeSpecialBanks ? d.history[ys] : d.historyExclSpecial[ys]) as YearMetrics | undefined;
      if (m && m.bankCount > 0) {
        const v = m[selectedMetric.id];
        if (v !== null && v !== undefined) {
          scored.push({ id: d.id, val: v });
        }
      }
    }
    scored.sort((a, b) => b.val - a.val);
    const map = new Map<string, { rank: number; total: number }>();
    scored.forEach((item, idx) => map.set(item.id, { rank: idx + 1, total: scored.length }));
    return map;
  }, [districts, includeSpecialBanks, ys, selectedMetric.id]);

  // Attach d3-zoom
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 8])
      .translateExtent([
        [-100, -100],
        [VIEW_WIDTH + 100, VIEW_HEIGHT + 100],
      ])
      .on('zoom', (event) => {
        const t = event.transform;
        setTransform({ x: t.x, y: t.y, k: t.k });
      });

    zoomBehaviorRef.current = z;
    select(svgEl).call(z);
    return () => {
      select(svgEl).on('.zoom', null);
    };
  }, []);

  const handleZoomBy = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    select(svgRef.current).call(zoomBehaviorRef.current.scaleBy, factor);
  };

  const handleResetZoom = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    select(svgRef.current).call(zoomBehaviorRef.current.transform, zoomIdentity);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setCursor({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const hoveredDistrict = hoveredId ? districts[hoveredId] : null;
  const hoveredMetrics = hoveredDistrict
    ? (includeSpecialBanks ? hoveredDistrict.history[ys] : hoveredDistrict.historyExclSpecial[ys])
    : null;
  const hoveredFeature = hoveredId ? featurePaths.find((f) => f.id === hoveredId) : null;
  const selectedFeature = selectedDistrictId ? featurePaths.find((f) => f.id === selectedDistrictId) : null;

  const emptyFill = isDark ? '#162238' : '#dfe5ee';
  const mutedFill = isDark ? '#141f33' : '#d9e0ea';

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      className="relative flex min-h-[62vh] flex-1 items-center justify-center overflow-hidden select-none md:min-h-0"
      style={{ backgroundColor: 'var(--map-bg)' }}
    >
      {/* Subtle Financial Grid Background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage: isDark
            ? 'radial-gradient(circle, rgba(138,160,190,0.16) 1px, transparent 1px)'
            : 'radial-gradient(circle, rgba(11,31,58,0.10) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Top-left Map Status Badge */}
      <div
        className="pointer-events-none absolute top-4 left-4 z-10 hidden rounded-xl border px-3.5 py-2 shadow-sm backdrop-blur-sm sm:block"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 90%, transparent)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          Aktive Projektion · {selectedYear}
        </div>
        <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          {selectedMetric.label}
        </div>
      </div>

      {/* Main Interactive SVG Map */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        role="img"
        aria-label="Interaktive Deutschlandkarte der VR-Banken"
      >
        <g transform={`translate(${transform.x},${transform.y}) scale(${transform.k})`}>
          {/* Base Choropleth Polygons (Strichstärke wird vererbt, Layer ist memoisiert) */}
          <g
            stroke="var(--map-stroke)"
            strokeWidth={(statePaths.length > 0 ? 0.55 : 1.1) / Math.sqrt(transform.k)}
          >
            <ChoroplethLayer
              featurePaths={featurePaths}
              districts={districts}
              ys={ys}
              metricId={selectedMetric.id}
              includeSpecialBanks={includeSpecialBanks}
              rangeFilter={rangeFilter}
              isRangeActive={isRangeActive}
              colorScale={colorScale}
              emptyFill={emptyFill}
              mutedFill={mutedFill}
              onHover={setHoveredId}
              onSelectDistrict={onSelectDistrict}
            />
          </g>

          {/* Crisp Bundesland Border Overlay (when viewing 400 Kreise) */}
          {statePaths.length > 0 && (
            <g className="pointer-events-none">
              {statePaths.map((sp) => (
                <path
                  key={`state-${sp.id}`}
                  d={sp.d}
                  fill="none"
                  stroke="var(--map-state-stroke)"
                  strokeWidth={1.15 / Math.sqrt(transform.k)}
                  strokeOpacity={0.7}
                />
              ))}
            </g>
          )}

          {/* Selected District Highlight Overlay */}
          {selectedFeature && (
            <path
              d={selectedFeature.d}
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth={2.5 / Math.sqrt(transform.k)}
              className="pointer-events-none"
            />
          )}

          {/* Hovered District Highlight Overlay (rendered on top so gold border never clips) */}
          {hoveredFeature && (
            <path
              d={hoveredFeature.d}
              fill="rgba(255, 255, 255, 0.08)"
              stroke="var(--map-hover-stroke)"
              strokeWidth={2.4 / Math.sqrt(transform.k)}
              className="pointer-events-none"
            />
          )}
        </g>
      </svg>

      {/* Zoom Controls */}
      <div
        className="absolute right-4 bottom-4 z-10 flex flex-col overflow-hidden rounded-xl border shadow-md"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => handleZoomBy(1.45)}
          title="Vergrößern"
          className="p-2 transition hover:bg-blue-500/10"
          style={{ color: 'var(--text-primary)' }}
        >
          <Plus className="h-4 w-4" />
        </button>
        <div className="h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
        <button
          type="button"
          onClick={() => handleZoomBy(1 / 1.45)}
          title="Verkleinern"
          className="p-2 transition hover:bg-blue-500/10"
          style={{ color: 'var(--text-primary)' }}
        >
          <Minus className="h-4 w-4" />
        </button>
        <div className="h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
        <button
          type="button"
          onClick={handleResetZoom}
          title="Ansicht zurücksetzen"
          className="p-2 transition hover:bg-blue-500/10"
          style={{ color: 'var(--text-primary)' }}
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>

      {/* Floating Financial Hover Tooltip */}
      {hoveredDistrict && (
        <div
          className="pointer-events-none absolute z-20 w-64 rounded-xl border p-3 shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 96%, transparent)',
            borderColor: 'var(--border-strong)',
            left: Math.min(cursor.x + 18, (containerRef.current?.clientWidth ?? 800) - 275),
            top: Math.max(12, Math.min(cursor.y - 12, (containerRef.current?.clientHeight ?? 600) - 180)),
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {hoveredDistrict.name}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {hoveredDistrict.type} · {hoveredDistrict.stateName}
              </div>
            </div>
            {rankMap.has(hoveredDistrict.id) && (
              <span
                className="font-mono-num shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--accent-gold) 16%, transparent)',
                  color: 'var(--accent-gold)',
                }}
              >
                #{rankMap.get(hoveredDistrict.id)!.rank}
              </span>
            )}
          </div>

          <div className="my-2 h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

          {hoveredMetrics && hoveredMetrics.bankCount > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {selectedMetric.shortLabel} ({selectedYear})
                </span>
                <span className="font-mono-num text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {formatMetricValue(hoveredMetrics[selectedMetric.id], selectedMetric.unit, false)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5 text-[11px]">
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>VR-Banken: </span>
                  <span className="font-mono-num font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    {hoveredMetrics.bankCount}
                  </span>
                </div>
                <div className="text-right">
                  <span style={{ color: 'var(--text-muted)' }}>Bilanz YoY: </span>
                  <span
                    className="font-mono-num font-semibold"
                    style={{
                      color:
                        hoveredMetrics.yoyBilanzsummePct === null
                          ? 'var(--text-muted)'
                          : hoveredMetrics.yoyBilanzsummePct >= 0
                          ? 'var(--accent-emerald)'
                          : 'var(--accent-crimson)',
                    }}
                  >
                    {formatSignedPercent(hoveredMetrics.yoyBilanzsummePct)}
                  </span>
                </div>
              </div>

              <div className="pt-1 text-[10px] font-medium" style={{ color: 'var(--accent-primary)' }}>
                Klicken für vollständiges Kennzahlen-Dossier →
              </div>
            </div>
          ) : (
            <div className="space-y-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <p className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                Kein eigener VR-Bank-Hauptsitz ({selectedYear})
              </p>
              <p>Versorgung über Filialen benachbarter Genossenschaftsbanken.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
