import { useEffect, useState } from 'react';
import type { FeatureCollection, Geometry } from 'geojson';
import { VRAtlasDataset } from '../types/metrics';

export interface GeoFeatureProps {
  id: string;
  name: string;
  type: string;
  stateCode: string;
  stateName: string;
}

export type GermanyGeoJSON = FeatureCollection<Geometry, GeoFeatureProps>;

interface AtlasDataState {
  dataset: VRAtlasDataset | null;
  kreiseGeo: GermanyGeoJSON | null;
  laenderGeo: GermanyGeoJSON | null;
  loading: boolean;
  error: string | null;
}

export function useAtlasData(): AtlasDataState {
  const [state, setState] = useState<AtlasDataState>({
    dataset: null,
    kreiseGeo: null,
    laenderGeo: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const base = import.meta.env.BASE_URL;
        const [dsRes, kRes, lRes] = await Promise.all([
          fetch(`${base}data/vr_dataset.json`),
          fetch(`${base}data/germany_kreise.json`),
          fetch(`${base}data/germany_laender.json`),
        ]);
        if (!dsRes.ok || !kRes.ok || !lRes.ok) {
          throw new Error('Fehler beim Laden der VR-Banken- und Geodaten.');
        }
        const [dataset, kreiseGeo, laenderGeo] = await Promise.all([
          dsRes.json() as Promise<VRAtlasDataset>,
          kRes.json() as Promise<GermanyGeoJSON>,
          lRes.json() as Promise<GermanyGeoJSON>,
        ]);
        if (!cancelled) {
          setState({ dataset, kreiseGeo, laenderGeo, loading: false, error: null });
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            dataset: null,
            kreiseGeo: null,
            laenderGeo: null,
            loading: false,
            error: err instanceof Error ? err.message : 'Unbekannter Ladefehler',
          });
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
