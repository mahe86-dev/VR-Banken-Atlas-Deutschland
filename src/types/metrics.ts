export type MetricCategory = 'volumen' | 'relationen' | 'wachstum' | 'struktur';

export type MetricKey =
  | 'bilanzsummeMio'
  | 'einlagenMio'
  | 'spareinlagenMio'
  | 'krediteMio'
  | 'loanToDepositRatio'
  | 'sparquotePct'
  | 'bilanzsummePerCapita'
  | 'einlagenPerCapita'
  | 'kreditePerCapita'
  | 'avgBilanzsummeMio'
  | 'bankCount'
  | 'yoyBilanzsummePct'
  | 'yoyEinlagenPct'
  | 'yoyKreditePct';

export type MetricUnit = 'mio_eur' | 'eur' | 'percent' | 'count';

export type ColorScheme = 'sequential_navy' | 'sequential_teal' | 'diverging_growth';

export interface MetricDefinition {
  id: MetricKey;
  label: string;
  shortLabel: string;
  category: MetricCategory;
  unit: MetricUnit;
  description: string;
  formula?: string;
  colorScheme: ColorScheme;
  source: string;
  /** Whether summing across districts is meaningful (e.g. Bilanzsumme = true, Ratio = false) */
  isAdditive: boolean;
}

export interface YearMetrics {
  year: number;
  bankCount: number;
  bilanzsummeMio: number;
  einlagenMio: number;
  spareinlagenMio: number;
  krediteMio: number;
  loanToDepositRatio: number | null;
  sparquotePct: number | null;
  avgBilanzsummeMio: number | null;
  bilanzsummePerCapita: number | null;
  einlagenPerCapita: number | null;
  kreditePerCapita: number | null;
  yoyBilanzsummePct: number | null;
  yoyEinlagenPct: number | null;
  yoyKreditePct: number | null;
}

export interface BoardCompensation {
  totalEur: number;
  memberCount: number;
  avgPerMemberEur: number | null;
  reportYear: number;
  source: string;
}

export interface BoardCompensationSummaryRow {
  name: string;
  ort: string;
  reportYear: number;
  totalEur: number;
  memberCount: number;
  avgPerMemberEur: number | null;
  source: string;
}

export interface BankRecord {
  rank: number;
  name: string;
  ort: string;
  bilanzsummeMio: number;
  einlagenMio: number;
  spareinlagenMio: number;
  krediteMio: number;
  loanToDepositRatio: number | null;
  bankType: 'standard' | 'sparda' | 'psd' | 'spezial';
  isSupraregional: boolean;
  boardCompensation?: BoardCompensation | null;
}

export interface DistrictRecord {
  id: string; // 5-digit AGS for Kreise, 2-digit AGS for Länder
  name: string;
  type: string; // "Landkreis" | "Kreisfreie Stadt" | "Bundesland"
  stateCode: string;
  stateName: string;
  population: number;
  hasAnyBankAllYears: boolean;
  history: Record<string, YearMetrics>;
  historyExclSpecial: Record<string, YearMetrics>;
  banksByYear: Record<string, BankRecord[]>;
}

export interface NationalYearBenchmark {
  year: number;
  bankCountOfficial?: number;
  bankstellen?: number;
  bilanzsummeMioOfficial?: number;
  einlagenMioOfficial?: number;
  krediteMioOfficial?: number;
  mitglieder?: number;
  mitarbeiter?: number;
  zinsueberschussMio?: number;
  /** Zinsüberschuss in % der durchschnittlichen Bilanzsumme (nur wo vom BVR ausgewiesen) */
  zinsueberschussPctDbs?: number;
  provisionsueberschussMio?: number;
  /** Provisionsüberschuss in % der durchschnittlichen Bilanzsumme (nur wo vom BVR ausgewiesen) */
  provisionsueberschussPctDbs?: number;
  verwaltungsaufwandMio?: number;
  teilbetriebsergebnisMio?: number;
  betriebsergebnisVorBewertungMio?: number;
  bewertungsergebnisMio?: number;
  jahresueberschussVorSteuernMio?: number;
  steuernMio?: number;
  /** Zuführung (negativ) zum Fonds für allgemeine Bankrisiken (§ 340g HGB) */
  zufuehrungFondsMio?: number;
  jahresueberschussNachSteuernMio?: number;
  /** Cost-Income-Ratio = Verwaltungsaufwand ÷ (Zinsüberschuss + Provisionsüberschuss) × 100 */
  cirPct?: number;
  source?: string;
}

export interface RegionalBenchmark {
  id: string;
  name: string;
  states: string[];
  year: number;
  bilanzsummeMrd: number;
  zinsueberschussMio?: number;
  zinsueberschussPrevMio?: number;
  jahresueberschussNachSteuernMio?: number;
  jahresueberschussNachSteuernPrevMio?: number;
  note: string;
}

export interface CapitalBenchmark {
  eigenmittelMio: number;
  cet1RatioPct: number;
  tier1RatioPct: number;
  totalCapitalRatioPct: number;
  leverageRatioPct: number;
  source: string;
}

export interface VRAtlasDataset {
  generatedAt: string;
  years: number[];
  latestYear: number;
  sources: {
    bvrLists: string;
    bvrBenchmarks: string;
    geodata: string;
    population: string;
  };
  kreise: Record<string, DistrictRecord>;
  laender: Record<string, DistrictRecord>;
  nationalAverages: {
    kreise: Record<string, Record<string, number>>;
    kreiseExclSpecial: Record<string, Record<string, number>>;
    laender: Record<string, Record<string, number>>;
    laenderExclSpecial: Record<string, Record<string, number>>;
  };
  benchmarks: {
    nationalByYear: Record<string, NationalYearBenchmark>;
    capital2025: CapitalBenchmark;
    regionalBenchmarks: RegionalBenchmark[];
    boardCompensationSummary?: BoardCompensationSummaryRow[];
  };
}

export const METRIC_DEFINITIONS: MetricDefinition[] = [
  {
    id: 'bilanzsummeMio',
    label: 'Bilanzsumme',
    shortLabel: 'Bilanzsumme',
    category: 'volumen',
    unit: 'mio_eur',
    description: 'Aggregierte Bilanzsumme aller im Bezirk ansässigen Genossenschaftsbanken.',
    colorScheme: 'sequential_navy',
    source: 'BVR-Liste aller Genossenschaftsbanken',
    isAdditive: true,
  },
  {
    id: 'einlagenMio',
    label: 'Kundeneinlagen',
    shortLabel: 'Einlagen',
    category: 'volumen',
    unit: 'mio_eur',
    description: 'Gesamte Verbindlichkeiten gegenüber Kunden (Sicht-, Termin- und Spareinlagen).',
    colorScheme: 'sequential_navy',
    source: 'BVR-Liste aller Genossenschaftsbanken',
    isAdditive: true,
  },
  {
    id: 'krediteMio',
    label: 'Kundenkredite (Forderungen)',
    shortLabel: 'Kundenkredite',
    category: 'volumen',
    unit: 'mio_eur',
    description: 'Ausleihungen und Forderungen an Privat- und Firmenkunden im Bezirk.',
    colorScheme: 'sequential_navy',
    source: 'BVR-Liste aller Genossenschaftsbanken',
    isAdditive: true,
  },
  {
    id: 'spareinlagenMio',
    label: 'Spareinlagen',
    shortLabel: 'Spareinlagen',
    category: 'volumen',
    unit: 'mio_eur',
    description: 'Klassische Spareinlagen der Kunden bei den ansässigen VR-Banken.',
    colorScheme: 'sequential_teal',
    source: 'BVR-Liste aller Genossenschaftsbanken',
    isAdditive: true,
  },
  {
    id: 'bilanzsummePerCapita',
    label: 'Bilanzsumme pro Einwohner',
    shortLabel: 'Bilanz / Einw.',
    category: 'relationen',
    unit: 'eur',
    description: 'Bilanzsumme normiert auf die Einwohnerzahl des Bezirks für fairen Größenvergleich.',
    formula: 'Bilanzsumme (€) ÷ Einwohner',
    colorScheme: 'sequential_teal',
    source: 'BVR + Destatis/Wikidata Einwohner',
    isAdditive: false,
  },
  {
    id: 'einlagenPerCapita',
    label: 'Kundeneinlagen pro Einwohner',
    shortLabel: 'Einlagen / Einw.',
    category: 'relationen',
    unit: 'eur',
    description: 'Durchschnittliches Einlagenvolumen je Einwohner im Bezirk.',
    formula: 'Kundeneinlagen (€) ÷ Einwohner',
    colorScheme: 'sequential_teal',
    source: 'BVR + Destatis/Wikidata Einwohner',
    isAdditive: false,
  },
  {
    id: 'kreditePerCapita',
    label: 'Kundenkredite pro Einwohner',
    shortLabel: 'Kredite / Einw.',
    category: 'relationen',
    unit: 'eur',
    description: 'Durchschnittliches Kreditvolumen je Einwohner im Bezirk.',
    formula: 'Kundenkredite (€) ÷ Einwohner',
    colorScheme: 'sequential_teal',
    source: 'BVR + Destatis/Wikidata Einwohner',
    isAdditive: false,
  },
  {
    id: 'loanToDepositRatio',
    label: 'Kredit-Einlagen-Verhältnis (LDR)',
    shortLabel: 'LDR (%)',
    category: 'relationen',
    unit: 'percent',
    description: 'Verhältnis von Kundenkrediten zu Kundeneinlagen. Misst die Refinanzierungs- und Liquiditätsstruktur.',
    formula: 'Kundenkredite ÷ Kundeneinlagen × 100',
    colorScheme: 'sequential_teal',
    source: 'Abgeleitet aus BVR-Einzelbankdaten',
    isAdditive: false,
  },
  {
    id: 'sparquotePct',
    label: 'Spareinlagen-Anteil',
    shortLabel: 'Sparanteil (%)',
    category: 'relationen',
    unit: 'percent',
    description: 'Anteil klassischer Spareinlagen an den gesamten Kundeneinlagen.',
    formula: 'Spareinlagen ÷ Kundeneinlagen × 100',
    colorScheme: 'sequential_teal',
    source: 'Abgeleitet aus BVR-Einzelbankdaten',
    isAdditive: false,
  },
  {
    id: 'yoyBilanzsummePct',
    label: 'Bilanzwachstum (YoY)',
    shortLabel: 'Wachstum Bilanz',
    category: 'wachstum',
    unit: 'percent',
    description: 'Prozentuale Veränderung der Bezirks-Bilanzsumme gegenüber dem Vorjahr.',
    formula: '(Bilanz_t ÷ Bilanz_{t-1} − 1) × 100',
    colorScheme: 'diverging_growth',
    source: 'BVR-Mehrjahresvergleich',
    isAdditive: false,
  },
  {
    id: 'yoyEinlagenPct',
    label: 'Einlagenwachstum (YoY)',
    shortLabel: 'Wachstum Einlagen',
    category: 'wachstum',
    unit: 'percent',
    description: 'Prozentuale Veränderung der Kundeneinlagen gegenüber dem Vorjahr.',
    formula: '(Einlagen_t ÷ Einlagen_{t-1} − 1) × 100',
    colorScheme: 'diverging_growth',
    source: 'BVR-Mehrjahresvergleich',
    isAdditive: false,
  },
  {
    id: 'yoyKreditePct',
    label: 'Kreditwachstum (YoY)',
    shortLabel: 'Wachstum Kredite',
    category: 'wachstum',
    unit: 'percent',
    description: 'Prozentuale Veränderung der Kundenkredite gegenüber dem Vorjahr.',
    formula: '(Kredite_t ÷ Kredite_{t-1} − 1) × 100',
    colorScheme: 'diverging_growth',
    source: 'BVR-Mehrjahresvergleich',
    isAdditive: false,
  },
  {
    id: 'bankCount',
    label: 'Anzahl VR-Banken (Hauptsitze)',
    shortLabel: 'Anzahl Banken',
    category: 'struktur',
    unit: 'count',
    description: 'Anzahl selbstständiger Genossenschaftsbanken mit Hauptsitz im Bezirk.',
    colorScheme: 'sequential_navy',
    source: 'BVR-Liste aller Genossenschaftsbanken',
    isAdditive: true,
  },
  {
    id: 'avgBilanzsummeMio',
    label: 'Ø Institutsgröße (Bilanzsumme)',
    shortLabel: 'Ø Bankgröße',
    category: 'struktur',
    unit: 'mio_eur',
    description: 'Durchschnittliche Bilanzsumme pro selbstständiger VR-Bank im Bezirk (Indikator für Konsolidierung).',
    formula: 'Bilanzsumme ÷ Anzahl VR-Banken',
    colorScheme: 'sequential_navy',
    source: 'Abgeleitet aus BVR-Einzelbankdaten',
    isAdditive: false,
  },
];

export const METRIC_MAP: Record<MetricKey, MetricDefinition> = METRIC_DEFINITIONS.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<MetricKey, MetricDefinition>
);

export const CATEGORY_LABELS: Record<MetricCategory, string> = {
  volumen: 'Bilanz & Geschäftsvolumen',
  relationen: 'Pro-Kopf & Bilanzrelationen',
  wachstum: 'Wachstum zum Vorjahr (YoY)',
  struktur: 'Institutsstruktur & Konzentration',
};
