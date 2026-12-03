/**
 * Plausibilitätstests für den ausgelieferten Datensatz public/data/vr_dataset.json.
 * Laufen mit `npm test` (und damit in der CI vor jedem Deploy), damit fehlerhafte
 * Pipeline-Läufe (Altblöcke im PDF, falsche Geozuordnung, inkonsistente GuV) auffallen.
 */
import { describe, expect, it } from 'vitest';
import rawDataset from '../public/data/vr_dataset.json?raw';
import { DistrictRecord, VRAtlasDataset, YearMetrics } from './types/metrics';

const ds = JSON.parse(rawDataset) as VRAtlasDataset;
const kreise = Object.values(ds.kreise);
const laender = Object.values(ds.laender);
const yearKeys = ds.years.map(String);

const sumBy = (rows: DistrictRecord[], ys: string, key: keyof YearMetrics) =>
  rows.reduce((acc, r) => acc + ((r.history[ys]?.[key] as number | null) ?? 0), 0);

describe('Datensatz: Struktur', () => {
  it('enthält 2018–2025 lückenlos und latestYear ist das neueste Jahr', () => {
    expect(ds.years).toEqual([2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]);
    expect(ds.latestYear).toBe(Math.max(...ds.years));
  });

  it('hat 400 Kreise und 16 Länder mit Historie für jedes Jahr', () => {
    expect(kreise).toHaveLength(400);
    expect(laender).toHaveLength(16);
    for (const r of [...kreise, ...laender]) {
      for (const ys of yearKeys) {
        expect(r.history[ys], `${r.name} ${ys}`).toBeDefined();
        expect(r.historyExclSpecial[ys], `${r.name} ${ys}`).toBeDefined();
      }
    }
  });

  it('hat positive Einwohnerzahlen und Länder = Summe der Kreise', () => {
    const popKreise = kreise.reduce((a, r) => a + r.population, 0);
    const popLaender = laender.reduce((a, r) => a + r.population, 0);
    expect(kreise.every((r) => r.population > 0)).toBe(true);
    expect(popKreise).toBeGreaterThan(80_000_000);
    expect(popKreise).toBeLessThan(86_000_000);
    expect(Math.abs(popLaender - popKreise) / popKreise).toBeLessThan(0.001);
  });
});

describe.each(yearKeys)('Datensatz %s: Banken und Summen', (ys) => {
  const official = ds.benchmarks.nationalByYear[ys];
  const banksKreise = sumBy(kreise, ys, 'bankCount');
  const banksLaender = sumBy(laender, ys, 'bankCount');
  const bsKreise = sumBy(kreise, ys, 'bilanzsummeMio');
  const bsLaender = sumBy(laender, ys, 'bilanzsummeMio');

  it('Kreis- und Ländersummen stimmen überein', () => {
    expect(banksLaender).toBe(banksKreise);
    expect(Math.abs(bsLaender - bsKreise)).toBeLessThan(5);
  });

  it('Bankanzahl und Bilanzsumme passen zur offiziellen BVR-Statistik (ohne BAG Hamm/TeamBank)', () => {
    expect(official?.bankCountOfficial).toBeDefined();
    const diff = official!.bankCountOfficial! - banksKreise;
    expect(diff).toBeGreaterThanOrEqual(0);
    expect(diff).toBeLessThanOrEqual(3);
    const dev = Math.abs(bsKreise / official!.bilanzsummeMioOfficial! - 1);
    expect(dev).toBeLessThan(0.02);
  });

  it('Banklisten sind vollständig und keine Bank ist doppelt zugeordnet', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const r of kreise) {
      const list = r.banksByYear[ys] ?? [];
      expect(list.length, `${r.name} ${ys}`).toBe(r.history[ys].bankCount);
      for (const b of list) {
        const key = `${b.name}|${b.ort}|${b.bilanzsummeMio}`;
        if (seen.has(key)) dupes.push(`${b.name} (${seen.get(key)} / ${r.id})`);
        seen.set(key, r.id);
      }
    }
    for (const r of laender) {
      expect((r.banksByYear[ys] ?? []).length, `${r.name} ${ys}`).toBe(r.history[ys].bankCount);
    }
    expect(dupes).toEqual([]);
  });

  it('Wachstumsraten beziehen sich auf das direkte Vorjahr', () => {
    const prevYs = String(Number(ys) - 1);
    if (!yearKeys.includes(prevYs)) return;
    for (const r of [...kreise, ...laender]) {
      const cur = r.history[ys];
      const prev = r.history[prevYs];
      if (cur.bankCount > 0 && prev.bilanzsummeMio > 0 && cur.yoyBilanzsummePct !== null) {
        const expected = (cur.bilanzsummeMio / prev.bilanzsummeMio - 1) * 100;
        expect(cur.yoyBilanzsummePct, `${r.name} ${ys}`).toBeCloseTo(expected, 1);
      }
      // Ohne Hauptsitz im Vorjahr gibt es keine Wachstumsrate (nicht gegen ein älteres Jahr rechnen)
      if (prev.bankCount === 0) {
        expect(cur.yoyBilanzsummePct, `${r.name} ${ys}`).toBeNull();
      }
    }
  });

  it('nationale Vergleichswerte sind korrekt definiert', () => {
    const avg = ds.nationalAverages.kreise[ys];
    const withBanks = kreise.filter((r) => r.history[ys].bankCount > 0).length;
    // additiv: Durchschnitt je Kreis mit Hauptsitz
    expect(avg.bilanzsummeMio).toBeCloseTo(bsKreise / withBanks, 0);
    // Quoten: Bundesaggregat
    const ldr = (sumBy(kreise, ys, 'krediteMio') / sumBy(kreise, ys, 'einlagenMio')) * 100;
    expect(avg.loanToDepositRatio).toBeCloseTo(ldr, 0);
  });
});

describe('Datensatz: bekannte Hauptsitze (Regressionstest Geozuordnung)', () => {
  const expected: Record<string, string> = {
    'volksbank lahr': '08317',
    'volksbank gronau-ahaus': '05554',
    'donau-iller bank': '08425',
    'volksbank hamm/sieg': '07132',
    'vr bank westküste': '01054',
    'deutsche apotheker- und ärztebank': '05111',
    'berliner volksbank': '11000',
  };

  it('ordnet geprüfte Banken in allen Jahren dem richtigen Kreis zu', () => {
    const wrong: string[] = [];
    for (const r of kreise) {
      for (const [ys, banks] of Object.entries(r.banksByYear)) {
        for (const b of banks) {
          const low = b.name.toLowerCase();
          for (const [sub, ags] of Object.entries(expected)) {
            if (low.includes(sub) && r.id !== ags) wrong.push(`${ys} ${b.name} -> ${r.id} (erwartet ${ags})`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('Datensatz: BVR-GuV-Benchmarks', () => {
  it.each(yearKeys)('GuV %s ist in sich konsistent', (ys) => {
    const row = ds.benchmarks.nationalByYear[ys];
    const zins = row.zinsueberschussMio!;
    const prov = row.provisionsueberschussMio!;
    const va = row.verwaltungsaufwandMio!;
    expect(zins).toBeGreaterThan(10_000);
    expect(prov).toBeGreaterThan(3_000);
    // CIR einheitlich = Verwaltungsaufwand ÷ (Zins- + Provisionsüberschuss)
    expect(row.cirPct).toBeCloseTo((100 * va) / (zins + prov), 1);
    // Jahresüberschuss vor Steuern − Steuern + Fondszuführung ≈ nach Steuern
    const calc = row.jahresueberschussVorSteuernMio! - row.steuernMio! + row.zufuehrungFondsMio!;
    expect(Math.abs(calc - row.jahresueberschussNachSteuernMio!)).toBeLessThanOrEqual(100);
  });
});
