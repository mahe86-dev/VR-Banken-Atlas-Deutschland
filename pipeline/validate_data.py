"""Validate the generated public/data/vr_dataset.json and GeoJSON files for 100% integrity."""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

PROC_DIR = Path(__file__).resolve().parent / "processed"
PUBLIC_DATA_DIR = Path(__file__).resolve().parent.parent / "public" / "data"


def assert_true(cond: bool, msg: str) -> None:
    if not cond:
        print(f"[FAIL] {msg}")
        sys.exit(1)
    print(f"[PASS] {msg}")


def main() -> None:
    dataset = json.loads((PUBLIC_DATA_DIR / "vr_dataset.json").read_text(encoding="utf-8"))
    kreise_geo = json.loads((PUBLIC_DATA_DIR / "germany_kreise.json").read_text(encoding="utf-8"))
    laender_geo = json.loads((PUBLIC_DATA_DIR / "germany_laender.json").read_text(encoding="utf-8"))
    parsed_banks = json.loads((PROC_DIR / "parsed_bvr_banks.json").read_text(encoding="utf-8"))

    # 1. GeoJSON feature counts
    assert_true(len(kreise_geo["features"]) == 400, f"BKG Kreise GeoJSON has exactly 400 features")
    assert_true(len(laender_geo["features"]) == 16, f"BKG Länder GeoJSON has exactly 16 features")

    geo_kreis_ids = {f["properties"]["id"] for f in kreise_geo["features"]}
    geo_land_ids = {f["properties"]["id"] for f in laender_geo["features"]}
    assert_true(geo_kreis_ids == set(dataset["kreise"].keys()), "100% 1:1 ID match between Kreise GeoJSON and dataset")
    assert_true(geo_land_ids == set(dataset["laender"].keys()), "100% 1:1 ID match between Länder GeoJSON and dataset")

    # 2. Verify 100% of parsed banks across all years were geocoded and aggregated
    years = dataset["years"]
    assert_true(years == [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025], f"8 consecutive years present: {years}")

    for yr in years:
        ys = str(yr)
        raw_count = len(parsed_banks[ys])
        raw_bs_mio = sum(b["bilanzsummeTsd"] for b in parsed_banks[ys]) / 1000.0
        agg_count_kreise = sum(r["history"][ys]["bankCount"] for r in dataset["kreise"].values())
        agg_bs_kreise = sum(r["history"][ys]["bilanzsummeMio"] for r in dataset["kreise"].values())
        agg_count_laender = sum(r["history"][ys]["bankCount"] for r in dataset["laender"].values())
        agg_bs_laender = sum(r["history"][ys]["bilanzsummeMio"] for r in dataset["laender"].values())

        assert_true(
            agg_count_kreise == raw_count and agg_count_laender == raw_count,
            f"Year {yr}: 100% bank count match ({agg_count_kreise}/{raw_count} banks)",
        )
        assert_true(
            abs(agg_bs_kreise - raw_bs_mio) < 5.0 and abs(agg_bs_laender - raw_bs_mio) < 5.0,
            f"Year {yr}: Total Bilanzsumme reconciled ({agg_bs_kreise / 1000:.2f} Mrd. € vs raw {raw_bs_mio / 1000:.2f} Mrd. €)",
        )

        # BVR-Liste ohne BAG Hamm und TeamBank -> 0–3 Institute weniger als die offizielle Zählung
        official = dataset["benchmarks"]["nationalByYear"].get(ys, {})
        if official.get("bankCountOfficial"):
            diff = official["bankCountOfficial"] - raw_count
            assert_true(0 <= diff <= 3, f"Year {yr}: bank count {raw_count} plausible vs. official {official['bankCountOfficial']}")
        if official.get("bilanzsummeMioOfficial"):
            dev = abs(raw_bs_mio / official["bilanzsummeMioOfficial"] - 1)
            assert_true(dev < 0.02, f"Year {yr}: Bilanzsumme within 2% of official BVR total ({100 * dev:.2f}%)")

        # Liste muss streng nach Bilanzsumme sortiert sein (sonst angehängte Altblöcke / Duplikate)
        bs_seq = [b["bilanzsummeTsd"] for b in sorted(parsed_banks[ys], key=lambda b: b["rank"])]
        assert_true(all(a >= b for a, b in zip(bs_seq, bs_seq[1:])), f"Year {yr}: bank list sorted by Bilanzsumme (no stale block)")

        # Bankliste der Bundesländer muss vollständig sein
        incomplete = [
            r["name"] for r in dataset["laender"].values() if len(r["banksByYear"][ys]) != r["history"][ys]["bankCount"]
        ]
        assert_true(not incomplete, f"Year {yr}: Länder bank lists complete {incomplete[:3]}")

    # 2b. Regressionstest Geozuordnung: geprüfte Hauptsitze (Teilstring Bankname -> AGS)
    expected_hq = {
        "volksbank lahr": "08317",
        "volksbank gronau-ahaus": "05554",
        "volksbank erft": "05362",
        "donau-iller bank": "08425",
        "volksbank filder": "08116",
        "volksbank halle/westf.": "05754",
        "volksbank hamm/sieg": "07132",
        "vr bank westküste": "01054",
        "volksbank greven": "05566",
        "volksbank lauterbach-schlitz": "06535",
        "volksbank weschnitztal": "06431",
        "volksbank eisenberg": "16074",
        "dettinger bank": "08415",
        "brühler bank": "05362",
        "deutsche apotheker- und ärztebank": "05111",
        "berliner volksbank": "11000",
    }
    wrong_hq = []
    for ags, rec in dataset["kreise"].items():
        for ys, banks in rec["banksByYear"].items():
            for b in banks:
                low = b["name"].lower()
                for sub, exp in expected_hq.items():
                    if sub in low and ags != exp:
                        wrong_hq.append(f"{ys} {b['name']} -> {ags} (erwartet {exp})")
    assert_true(not wrong_hq, f"Known bank headquarters mapped correctly {wrong_hq[:3]}")

    # 3. Verify no NaN / Infinity / negative stock values
    bad_vals = 0
    non_positive_pop = [rec["id"] for rec in list(dataset["kreise"].values()) + list(dataset["laender"].values()) if rec["population"] <= 0]
    assert_true(not non_positive_pop, f"Positive population for all districts {non_positive_pop[:5]}")
    total_pop = sum(rec["population"] for rec in dataset["kreise"].values())
    assert_true(80_000_000 < total_pop < 86_000_000, f"Total population plausible ({total_pop:,})")
    for rec in list(dataset["kreise"].values()) + list(dataset["laender"].values()):
        for ys, ym in rec["history"].items():
            for k, v in ym.items():
                if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
                    bad_vals += 1
            if ym["bilanzsummeMio"] < 0 or ym["einlagenMio"] < 0 or ym["krediteMio"] < 0:
                bad_vals += 1
    assert_true(bad_vals == 0, "Zero NaN, Infinity, or negative stock values across all districts & years")

    # 4. Verify GuV benchmarks present
    bm = dataset["benchmarks"]
    assert_true("2025" in bm["nationalByYear"] and "zinsueberschussMio" in bm["nationalByYear"]["2025"], "BVR 2025 GuV benchmarks present")
    for ys, row in sorted(bm["nationalByYear"].items()):
        needed = ("zinsueberschussMio", "provisionsueberschussMio", "verwaltungsaufwandMio", "jahresueberschussVorSteuernMio",
                  "steuernMio", "zufuehrungFondsMio", "jahresueberschussNachSteuernMio", "cirPct")
        assert_true(all(k in row for k in needed), f"GuV {ys}: all core fields present")
        calc = row["jahresueberschussVorSteuernMio"] - row["steuernMio"] + row["zufuehrungFondsMio"]
        assert_true(abs(calc - row["jahresueberschussNachSteuernMio"]) <= 100, f"GuV {ys}: vor Steuern − Steuern + Fonds ≈ nach Steuern")
        cir = 100 * row["verwaltungsaufwandMio"] / (row["zinsueberschussMio"] + row["provisionsueberschussMio"])
        assert_true(abs(cir - row["cirPct"]) < 0.11, f"GuV {ys}: CIR consistent with components ({row['cirPct']}%)")
    assert_true(len(bm["regionalBenchmarks"]) >= 3, f"Regionalverband GuV benchmarks present ({len(bm['regionalBenchmarks'])})")

    print("\nALL DATA VALIDATION CHECKS PASSED!")


if __name__ == "__main__":
    main()
