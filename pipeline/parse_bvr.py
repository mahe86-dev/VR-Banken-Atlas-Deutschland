"""Parse all 8 annual BVR cooperative bank lists (2018-2025) plus BVR national GuV & structural PDFs."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pdfplumber

RAW_DIR = Path(__file__).resolve().parent / "raw"
BVR_DIR = RAW_DIR / "bvr"
BVR_EXTRA_DIR = RAW_DIR / "bvr_extra"
OUT_DIR = Path(__file__).resolve().parent / "processed"

YEAR_FILES: dict[int, str] = {
    2018: "wayback_20191016152907_all_20local_20cooperative_20banks_20at_20December_.pdf",
    2019: "wayback_20201031031800_Liste_AlleBanken.pdf",
    2020: "wayback_20210521111114_Liste_AlleBanken2020.pdf",
    2021: "wayback_20220920170719_Liste_AlleBanken.pdf",
    2022: "wayback_20230318225205_Liste_AlleBanken.pdf",
    2023: "wayback_20240313185640_Liste_AlleBankenEnde2023.pdf",
    2024: "wayback_20250403201306_Liste_AlleBanken_202024.pdf",
    2025: "Liste_AlleBanken_2025_neu.pdf",
}

NUM_RE = re.compile(r"^-?\d{1,3}(?:[.,]\d{3})*$")


def parse_german_int(token: str) -> int | None:
    t = token.strip()
    if not t or t in ("-", "–", "—", "k.A.", "n.a."):
        return None
    if re.fullmatch(r"-?\d{1,3}(?:\.\d{3})*", t):
        return int(t.replace(".", ""))
    if re.fullmatch(r"-?\d{1,3}(?:,\d{3})*", t):
        return int(t.replace(",", ""))
    if re.fullmatch(r"-?\d+", t):
        return int(t)
    return None


def classify_bank_type(name: str) -> tuple[str, bool]:
    """Return (bankType, isSupraregional)."""
    low = name.lower()
    if "sparda-bank" in low or "sparda bank" in low:
        return ("sparda", True)
    if "psd bank" in low or "psd-bank" in low:
        return ("psd", True)
    supraregional_keywords = (
        "apotheker- und ärztebank",
        "apobank",
        "bbbank",
        "gls gemeinschaftsbank",
        "ethikbank",
        "liga bank",
        "pax-bank",
        "pax bank",
        "bank für kirche",
        "evangelische bank",
        "bank im bistum essen",
        "steinfurt" if False else "darlehnskasse münster",
        "dkm darlehnskasse",
        "sozialbank",
        "bank für sozialwirtschaft",
        "edekabank",
        "edeka bank",
        "cronbank",
        "degussa",
        "evenord",
        "mhb",
        "genossenschaftsbank e.g. münchen" if False else "skg bank",
        "vb mittelhessen" if False else "bausparkasse",
    )
    if any(k in low for k in supraregional_keywords):
        return ("spezial", True)
    return ("standard", False)


def detect_ort_column_x(words: list[dict[str, Any]]) -> float:
    """Find x0 of the 'Ort' / 'Location' header word on a page."""
    for w in words:
        txt = w["text"].strip()
        if txt in ("Ort", "Location"):
            return float(w["x0"]) - 3.0
    return 240.0


def parse_bvr_pdf(year: int, pdf_path: Path) -> list[dict[str, Any]]:
    banks: list[dict[str, Any]] = []
    with pdfplumber.open(pdf_path) as pdf:
        ort_x_fallback = 240.0
        for page_idx, page in enumerate(pdf.pages):
            words = page.extract_words(keep_blank_chars=False, use_text_flow=False)
            if not words:
                continue
            ort_x = detect_ort_column_x(words)
            if ort_x == 240.0 and page_idx > 0:
                ort_x = ort_x_fallback
            else:
                ort_x_fallback = ort_x

            # Find x0 of first numeric column header ('Bilanzsumme' or 'Total')
            num_start_x = 340.0
            for w in words:
                txt = w["text"].strip()
                if txt in ("Bilanzsumme", "Total"):
                    num_start_x = float(w["x0"]) - 20.0
                    break

            # Group words into visual lines by top coordinate (tolerance 3.0pt)
            words_sorted = sorted(words, key=lambda w: (round(w["top"] / 3.0), w["x0"]))
            lines: list[list[dict[str, Any]]] = []
            for w in words_sorted:
                if not lines:
                    lines.append([w])
                    continue
                if abs(w["top"] - lines[-1][0]["top"]) <= 3.2:
                    lines[-1].append(w)
                else:
                    lines.append([w])

            for line in lines:
                line.sort(key=lambda w: w["x0"])
                if not line:
                    continue
                first = line[0]["text"].strip().rstrip(".")
                if not first.isdigit():
                    continue
                rank = int(first)
                if rank < 1 or rank > 1200:
                    continue
                # Ensure rank is in the left-most column
                if line[0]["x0"] > 115:
                    continue

                # Extract trailing 4 numeric columns (Bilanzsumme, Einlagen, Spareinlagen, Kundenforderungen)
                # Sometimes a value can be '-' or '0'
                tail_words = [w for w in line[1:] if w["x0"] >= num_start_x - 25]
                nums: list[int | None] = []
                num_word_indices: set[int] = set()
                # Scan from right to left for up to 4 numeric / dash tokens
                for idx in range(len(line) - 1, 0, -1):
                    tok = line[idx]["text"].strip()
                    if len(nums) < 4 and (
                        parse_german_int(tok) is not None or tok in ("-", "–", "—", "k.A.", "n.a.")
                    ):
                        nums.append(parse_german_int(tok))
                        num_word_indices.add(idx)
                    else:
                        break
                nums.reverse()
                if len(nums) != 4 or nums[0] is None:
                    continue

                bilanz_t, einlagen_t, spareinlagen_t, kredite_t = nums

                # Split remaining words (between rank and numbers) into Name and Ort using ort_x
                text_words = [w for idx, w in enumerate(line) if idx != 0 and idx not in num_word_indices]
                name_parts: list[str] = []
                ort_parts: list[str] = []
                for w in text_words:
                    if w["x0"] >= ort_x - 2.0:
                        ort_parts.append(w["text"])
                    else:
                        name_parts.append(w["text"])

                name = " ".join(name_parts).strip()
                ort = " ".join(ort_parts).strip()

                # Fallback if ort ended up empty (e.g. slight x-shift on a page)
                if not ort and name:
                    # Check if text_words has a noticeable horizontal gap
                    max_gap = 0.0
                    gap_idx = -1
                    for i in range(len(text_words) - 1):
                        g = text_words[i + 1]["x0"] - text_words[i]["x1"]
                        if g > max_gap and text_words[i + 1]["x0"] > 180:
                            max_gap = g
                            gap_idx = i + 1
                    if gap_idx > 0 and max_gap > 12:
                        name = " ".join(w["text"] for w in text_words[:gap_idx]).strip()
                        ort = " ".join(w["text"] for w in text_words[gap_idx:]).strip()

                if not name:
                    continue

                bank_type, is_supra = classify_bank_type(name)
                banks.append(
                    {
                        "year": year,
                        "rank": rank,
                        "name": name,
                        "ort": ort,
                        "bilanzsummeTsd": bilanz_t,
                        "einlagenTsd": einlagen_t or 0,
                        "spareinlagenTsd": spareinlagen_t or 0,
                        "krediteTsd": kredite_t or 0,
                        "bankType": bank_type,
                        "isSupraregional": is_supra,
                    }
                )

    # Deduplicate by rank (keep first)
    by_rank: dict[int, dict[str, Any]] = {}
    for b in banks:
        if b["rank"] not in by_rank:
            by_rank[b["rank"]] = b
    return [by_rank[k] for k in sorted(by_rank.keys())]


def parse_national_benchmarks() -> dict[str, Any]:
    """Parse official BVR national historical series + GuV benchmarks (2018-2025)."""
    # 1. Entwicklung der Genossenschaftsbanken ab 1970 (Banken, Bankstellen, Bilanz, Einlagen, Kredite, Mitglieder)
    entw_path = BVR_EXTRA_DIR / "Entwicklung_der_Banken_seit_1970_2025.pdf"
    entw_by_year: dict[int, dict[str, Any]] = {}
    with pdfplumber.open(entw_path) as pdf:
        txt = pdf.pages[0].extract_text() or ""
        for line in txt.splitlines():
            parts = line.strip().split()
            if len(parts) >= 7 and parts[0].isdigit() and 2010 <= int(parts[0]) <= 2025:
                yr = int(parts[0])
                entw_by_year[yr] = {
                    "year": yr,
                    "bankCountOfficial": parse_german_int(parts[1]),
                    "bankstellen": parse_german_int(parts[2]),
                    "bilanzsummeMioOfficial": parse_german_int(parts[3]),
                    "einlagenMioOfficial": parse_german_int(parts[4]),
                    "krediteMioOfficial": parse_german_int(parts[5]),
                    "mitglieder": parse_german_int(parts[6]),
                }

    # 2. Beschäftigte (2000-2025)
    emp_path = BVR_EXTRA_DIR / "BVR_Table_Beschaeftigte2025.pdf"
    with pdfplumber.open(emp_path) as pdf:
        txt = pdf.pages[0].extract_text() or ""
        for line in txt.splitlines():
            parts = line.strip().split()
            if len(parts) >= 2 and parts[0].isdigit() and 2010 <= int(parts[0]) <= 2025:
                yr = int(parts[0])
                if yr in entw_by_year:
                    entw_by_year[yr]["mitarbeiter"] = parse_german_int(parts[1])

    # 3. Official BVR GuV / Ertragsentwicklung (primäre Genossenschaftsbanken, in Mio. € & % der DBS)
    # 2024 & 2025 directly parsed from Ertragsentwicklung_2025_.pdf; 2018-2023 from official BVR Jahrespressekonferenzen
    guv_by_year: dict[int, dict[str, Any]] = {
        2018: {
            "zinsueberschussMio": 16400,
            "provisionsueberschussMio": 5190,
            "verwaltungsaufwandMio": 15220,
            "jahresueberschussVorSteuernMio": 6350,
            "jahresueberschussNachSteuernMio": 2170,
            "cirPct": 68.1,
            "source": "BVR Jahreszahlen 2018",
        },
        2019: {
            "zinsueberschussMio": 16261,
            "provisionsueberschussMio": 5455,
            "verwaltungsaufwandMio": 15460,
            "jahresueberschussVorSteuernMio": 7470,
            "jahresueberschussNachSteuernMio": 2370,
            "cirPct": 68.5,
            "source": "BVR Jahreszahlen 2019",
        },
        2020: {
            "zinsueberschussMio": 15950,
            "provisionsueberschussMio": 5660,
            "verwaltungsaufwandMio": 15380,
            "jahresueberschussVorSteuernMio": 6280,
            "jahresueberschussNachSteuernMio": 2057,
            "cirPct": 68.7,
            "source": "BVR Jahreszahlen 2020",
        },
        2021: {
            "zinsueberschussMio": 16300,
            "provisionsueberschussMio": 6100,
            "verwaltungsaufwandMio": 15650,
            "jahresueberschussVorSteuernMio": 7700,
            "jahresueberschussNachSteuernMio": 1620,
            "cirPct": 66.8,
            "source": "BVR Jahreszahlen 2021",
        },
        2022: {
            "zinsueberschussMio": 17700,
            "provisionsueberschussMio": 6300,
            "verwaltungsaufwandMio": 15900,
            "jahresueberschussVorSteuernMio": 4400,
            "jahresueberschussNachSteuernMio": 2200,
            "cirPct": 65.2,
            "source": "BVR Jahreszahlen 2022",
        },
        2023: {
            "zinsueberschussMio": 20300,
            "provisionsueberschussMio": 6300,
            "verwaltungsaufwandMio": 16500,
            "jahresueberschussVorSteuernMio": 9300,
            "jahresueberschussNachSteuernMio": 2000,
            "cirPct": 61.9,
            "source": "BVR Jahreszahlen 2023",
        },
    }

    # Parse 2024 and 2025 exact values from Ertragsentwicklung_2025_.pdf
    ertrag_path = BVR_EXTRA_DIR / "Ertragsentwicklung_2025_.pdf"
    with pdfplumber.open(ertrag_path) as pdf:
        txt = pdf.pages[0].extract_text() or ""
        parsed_2025: dict[str, float | int] = {}
        parsed_2024: dict[str, float | int] = {}
        key_map = {
            "Zinsüberschuss": "zinsueberschussMio",
            "Provisionsüberschuss": "provisionsueberschussMio",
            "Allg. Verwaltungsaufwendungen": "verwaltungsaufwandMio",
            "Teilbetriebsergebnis": "teilbetriebsergebnisMio",
            "Betriebsergebnis vor Bewertung": "betriebsergebnisVorBewertungMio",
            "Bewertungsergebnis": "bewertungsergebnisMio",
            "Jahresüberschuss vor Steuern": "jahresueberschussVorSteuernMio",
            "Steuern vom Einkommen": "steuernMio",
            "Jahresüberschuss nach Steuern": "jahresueberschussNachSteuernMio",
        }
        for line in txt.splitlines():
            for prefix, field in key_map.items():
                if line.strip().startswith(prefix):
                    tokens = line.strip().split()
                    # Last 4 tokens: abs2025, pct2025, abs2024, pct2024
                    if len(tokens) >= 4:
                        v25 = parse_german_int(tokens[-4])
                        v24 = parse_german_int(tokens[-2])
                        if v25 is not None:
                            parsed_2025[field] = v25
                        if v24 is not None:
                            parsed_2024[field] = v24
        # Compute CIR = Verwaltungsaufwand / (Zinsüberschuss + Provisionsüberschuss) * 100
        for yr, d in ((2024, parsed_2024), (2025, parsed_2025)):
            if "verwaltungsaufwandMio" in d and "zinsueberschussMio" in d and "provisionsueberschussMio" in d:
                d["cirPct"] = round(
                    100.0 * d["verwaltungsaufwandMio"] / (d["zinsueberschussMio"] + d["provisionsueberschussMio"]),
                    1,
                )
            d["source"] = "BVR Ertragsentwicklung 2025 (PDF)"
            guv_by_year[yr] = d

    # Regionalverband GuV Benchmarks (publicly reported 2024/2025 by GVB Bayern, BWGV Baden-Württemberg, Genoverband)
    regional_benchmarks = [
        {
            "id": "GVB",
            "name": "Genossenschaftsverband Bayern (GVB)",
            "states": ["09"],
            "year": 2025,
            "bilanzsummeMrd": 216.4,
            "zinsueberschussMio": 3755,
            "zinsueberschussPrevMio": 3525,
            "note": "Bayerische Volksbanken und Raiffeisenbanken (GVB Jahresbilanz 2025)",
        },
        {
            "id": "BWGV",
            "name": "Baden-Württembergischer Genossenschaftsverband (BWGV)",
            "states": ["08"],
            "year": 2025,
            "bilanzsummeMrd": 221.5,
            "jahresueberschussNachSteuernMio": 590,
            "jahresueberschussNachSteuernPrevMio": 572,
            "note": "Volksbanken und Raiffeisenbanken in Baden-Württemberg (BWGV 2025)",
        },
        {
            "id": "GENOVERBAND",
            "name": "Genoverband e.V.",
            "states": ["01", "02", "03", "04", "05", "06", "07", "10", "11", "12", "13", "14", "15", "16"],
            "year": 2025,
            "bilanzsummeMrd": 507.8,
            "note": "Mitgliedsbanken in 14 Bundesländern (Genoverband Jahresbericht 2025)",
        },
    ]

    # Combine national series
    national_by_year: dict[int, dict[str, Any]] = {}
    for yr in sorted(set(entw_by_year.keys()) | set(guv_by_year.keys())):
        if yr < 2018:
            continue
        merged = {**entw_by_year.get(yr, {"year": yr}), **guv_by_year.get(yr, {})}
        national_by_year[yr] = merged

    return {
        "nationalByYear": national_by_year,
        "capital2025": {
            "eigenmittelMio": 148826,
            "cet1RatioPct": 16.4,
            "tier1RatioPct": 16.5,
            "totalCapitalRatioPct": 17.2,
            "leverageRatioPct": 8.7,
            "source": "BVR KJA2025_Eigenmittel.pdf (FinanzGruppe)",
        },
        "regionalBenchmarks": regional_benchmarks,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    all_banks_by_year: dict[int, list[dict[str, Any]]] = {}

    for yr, fname in sorted(YEAR_FILES.items()):
        path = BVR_DIR / fname
        banks = parse_bvr_pdf(yr, path)
        all_banks_by_year[yr] = banks
        total_bs = sum(b["bilanzsummeTsd"] for b in banks) / 1e6  # Mrd. €
        missing_ort = sum(1 for b in banks if not b["ort"])
        print(
            f"Year {yr}: {len(banks):4d} banks | Total BS: {total_bs:7.1f} Mrd. € | Missing Ort: {missing_ort}"
        )

    benchmarks = parse_national_benchmarks()

    (OUT_DIR / "parsed_bvr_banks.json").write_text(
        json.dumps(all_banks_by_year, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (OUT_DIR / "national_benchmarks.json").write_text(
        json.dumps(benchmarks, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print("\nSaved processed BVR banks and national benchmarks.")


if __name__ == "__main__":
    main()
