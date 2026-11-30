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

    # 3. Verify no NaN / Infinity / negative stock values
    bad_vals = 0
    for rec in list(dataset["kreise"].values()) + list(dataset["laender"].values()):
        assert_true(rec["population"] > 0, f"Positive population for {rec['id']}") if rec["population"] <= 0 else None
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
    assert_true(len(bm["regionalBenchmarks"]) >= 3, f"Regionalverband GuV benchmarks present ({len(bm['regionalBenchmarks'])})")

    print("\nALL DATA VALIDATION CHECKS PASSED!")


if __name__ == "__main__":
    main()
