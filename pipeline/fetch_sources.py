"""Fetch public BVR datasets (current + historical), official BKG Germany GeoJSON (400 Kreise + 16 Länder),
GeoNames DE Ort/PLZ/Lat/Lon mapping, Destatis/Wikidata district populations, and Wikidata bank enrichments."""

from __future__ import annotations

import io
import json
import re
import time
import zipfile
from pathlib import Path

import requests

RAW_DIR = Path(__file__).resolve().parent / "raw"
BVR_DIR = RAW_DIR / "bvr"
BVR_EXTRA_DIR = RAW_DIR / "bvr_extra"
GEO_DIR = RAW_DIR / "geo"
REF_DIR = RAW_DIR / "ref"

HEADERS = {
    "User-Agent": "VR-Banken-Atlas-Research/1.0 (educational open-data visualization)",
}


def ensure_dirs() -> None:
    for d in (RAW_DIR, BVR_DIR, BVR_EXTRA_DIR, GEO_DIR, REF_DIR):
        d.mkdir(parents=True, exist_ok=True)


def download_file(url: str, dest: Path, timeout: int = 45, overwrite: bool = False) -> bool:
    if dest.exists() and dest.stat().st_size > 100 and not overwrite:
        print(f"  [cache] {dest.name} ({dest.stat().st_size:,} bytes)")
        return True
    try:
        resp = requests.get(url, headers=HEADERS, timeout=timeout, allow_redirects=True)
        resp.raise_for_status()
        dest.write_bytes(resp.content)
        print(f"  [ok]    {dest.name} ({len(resp.content):,} bytes) <- {url}")
        return True
    except Exception as exc:
        print(f"  [fail]  {dest.name}: {exc}")
        return False


def fetch_bvr_current_and_historical() -> None:
    print("\n=== 1. Fetching BVR Lists (Current + Extra Stats + Historical) ===")
    # 1a. Inspect ALL PDF links on bvr.de Zahlen_Daten_Fakten
    all_pdfs: list[str] = []
    for page_url in (
        "https://www.bvr.de/Presse/Zahlen_Daten_Fakten",
        "https://www.bvr.de/Service/Zahlen_Daten_Fakten",
    ):
        try:
            r = requests.get(page_url, headers=HEADERS, timeout=30)
            if r.status_code == 200:
                found = re.findall(r'href=["\']([^"\']+\.pdf[^"\']*)["\']', r.text, flags=re.I)
                for link in found:
                    full = link if link.startswith("http") else f"https://www.bvr.de{link if link.startswith('/') else '/' + link}"
                    if full not in all_pdfs:
                        all_pdfs.append(full)
        except Exception as exc:
            print(f"  [skip]  {page_url}: {exc}")

    print(f"  [info]  Discovered {len(all_pdfs)} unique BVR PDFs on Zahlen_Daten_Fakten:")
    for idx, url in enumerate(all_pdfs):
        print(f"          [{idx}] {url}")
        safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", url.split("/")[-1])[:80]
        if not safe_name.lower().endswith(".pdf"):
            safe_name += ".pdf"
        dest = (BVR_DIR if "allebanken" in safe_name.lower() or "liste" in safe_name.lower() else BVR_EXTRA_DIR) / safe_name
        download_file(url, dest, timeout=45)

    # 1b. Query Wayback Machine CDX API for historical snapshots of Liste_AlleBanken
    cdx_queries = [
        "https://web.archive.org/cdx/search/cdx?url=www.bvr.de/p.nsf/0/D3E488DF22571CECC1257D0A005439B7/*&output=json&filter=statuscode:200&collapse=digest&from=2018&to=2026",
        "https://web.archive.org/cdx/search/cdx?url=bvr.de/p.nsf/0/D3E488DF22571CECC1257D0A005439B7/*&output=json&filter=statuscode:200&collapse=digest&from=2018&to=2026",
        "https://web.archive.org/cdx/search/cdx?url=www.bvr.de/p.nsf/*AlleBanken*&output=json&filter=statuscode:200&collapse=digest&from=2018&to=2026",
        "https://web.archive.org/cdx/search/cdx?url=www.bvr.de/p.nsf/*Alle_Banken*&output=json&filter=statuscode:200&collapse=digest&from=2018&to=2026",
        "https://web.archive.org/cdx/search/cdx?url=www.bvr.de/p.nsf/*Liste_*20*.pdf&output=json&filter=statuscode:200&collapse=digest&from=2018&to=2026",
    ]
    seen_digests: set[str] = set()
    snapshots: list[tuple[str, str, str]] = []
    for q in cdx_queries:
        try:
            r = requests.get(q, headers=HEADERS, timeout=35)
            if r.status_code == 200 and r.text.strip().startswith("["):
                rows = r.json()
                if len(rows) > 1:
                    header = rows[0]
                    ts_i = header.index("timestamp")
                    orig_i = header.index("original")
                    dig_i = header.index("digest")
                    for row in rows[1:]:
                        dig = row[dig_i]
                        if dig not in seen_digests:
                            seen_digests.add(dig)
                            snapshots.append((row[ts_i], row[orig_i], dig))
        except Exception as exc:
            print(f"  [cdx]   query error: {exc}")

    print(f"  [cdx]   Found {len(snapshots)} unique archived BVR PDF snapshots:")
    for ts, orig, _ in sorted(snapshots, key=lambda x: x[0], reverse=True):
        print(f"          {ts} -> {orig}")

    # Download unique snapshots (up to 15, newest first, avoiding duplicates by filename/year)
    for ts, orig, _ in sorted(snapshots, key=lambda x: x[0], reverse=True)[:18]:
        safe_tail = re.sub(r"[^A-Za-z0-9._-]+", "_", orig.split("/")[-1])[:50]
        dest = BVR_DIR / f"wayback_{ts}_{safe_tail}"
        if not dest.name.lower().endswith(".pdf"):
            dest = dest.with_suffix(".pdf")
        wayback_url = f"https://web.archive.org/web/{ts}id_/{orig}"
        ok = download_file(wayback_url, dest, timeout=60)
        if ok and not dest.read_bytes()[:5].startswith(b"%PDF-"):
            print(f"  [warn]  {dest.name} is not a valid PDF, removing")
            dest.unlink(missing_ok=True)
        time.sleep(0.4)


def fetch_geodata() -> None:
    print("\n=== 2. Fetching Official BKG Germany GeoJSON (400 Kreise + 16 Länder) ===")
    # Official German BKG VG2500 WFS (open data, dl-de/by-2-0, exact 400 Kreise + 16 Länder with 5-digit AGS)
    download_file(
        "https://sgx.geodatenzentrum.de/wfs_vg2500?service=WFS&version=2.0.0&request=GetFeature&typeNames=vg2500:vg2500_krs&outputFormat=application/json&srsName=EPSG:4326",
        GEO_DIR / "bkg_vg2500_kreise.geojson",
        timeout=60,
    )
    download_file(
        "https://sgx.geodatenzentrum.de/wfs_vg2500?service=WFS&version=2.0.0&request=GetFeature&typeNames=vg2500:vg2500_lan&outputFormat=application/json&srsName=EPSG:4326",
        GEO_DIR / "bkg_vg2500_laender.geojson",
        timeout=60,
    )


def fetch_reference_mappings() -> None:
    print("\n=== 3. Fetching GeoNames DE (Ort/PLZ/Lat/Lon) & Wikidata Banks ===")
    # GeoNames DE postal codes + coordinates
    geonames_txt = REF_DIR / "geonames_DE.txt"
    if not geonames_txt.exists():
        try:
            r = requests.get("https://download.geonames.org/export/zip/DE.zip", headers=HEADERS, timeout=45)
            r.raise_for_status()
            with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
                geonames_txt.write_bytes(zf.read("DE.txt"))
            print(f"  [ok]    geonames_DE.txt ({geonames_txt.stat().st_size:,} bytes)")
        except Exception as exc:
            print(f"  [fail]  geonames_DE.txt: {exc}")
    else:
        print(f"  [cache] geonames_DE.txt")

    # Wikidata SPARQL: German Cooperative Banks (instance of Volksbank/Raiffeisenbank/Genossenschaftsbank OR bank with legal form eG)
    sparql_banks = """
    SELECT DISTINCT ?bank ?bankLabel ?hqLabel ?employees ?members ?website ?blz ?founded WHERE {
      ?bank wdt:P17 wd:Q183 .
      {
        ?bank wdt:P31/wdt:P279* wd:Q707582 .
      } UNION {
        ?bank wdt:P31/wdt:P279* wd:Q1502985 .
      } UNION {
        ?bank wdt:P31/wdt:P279* wd:Q22687 .
        ?bank wdt:P1454 wd:Q1294769 .
      }
      OPTIONAL { ?bank wdt:P159 ?hq . }
      OPTIONAL { ?bank wdt:P1128 ?employees . }
      OPTIONAL { ?bank wdt:P2124 ?members . }
      OPTIONAL { ?bank wdt:P856 ?website . }
      OPTIONAL { ?bank wdt:P1103 ?blz . }
      OPTIONAL { ?bank wdt:P571 ?founded . }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". }
    }
    """
    dest_banks = REF_DIR / "wikidata_banks.json"
    try:
        r = requests.get(
            "https://query.wikidata.org/sparql",
            params={"query": sparql_banks, "format": "json"},
            headers={**HEADERS, "Accept": "application/sparql-results+json"},
            timeout=60,
        )
        r.raise_for_status()
        data = r.json()
        rows = data["results"]["bindings"]
        if len(rows) > 0:
            dest_banks.write_text(r.text, encoding="utf-8")
        print(f"  [ok]    wikidata_banks.json ({len(rows)} rows)")
    except Exception as exc:
        print(f"  [fail]  wikidata_banks.json: {exc}")


SPARQL_DISTRICT_POPULATION = """
SELECT ?item ?ags ?itemLabel ?pop ?popDate ?area WHERE {
  ?item wdt:P440 ?ags .
  FILTER(STRLEN(?ags) = 5)
  ?item p:P1082 ?popStatement .
  ?popStatement ps:P1082 ?pop .
  OPTIONAL { ?popStatement pq:P585 ?popDate . }
  OPTIONAL { ?item wdt:P2046 ?area . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de". }
}
"""


def fetch_district_populations(dest: Path | None = None) -> bool:
    """Kreis-Einwohnerzahlen (Wikidata P1082 inkl. Stichtag P585) für geocode_aggregate.load_populations()."""
    dest = dest or (REF_DIR / "wikidata_districts.json")
    try:
        r = requests.get(
            "https://query.wikidata.org/sparql",
            params={"query": SPARQL_DISTRICT_POPULATION, "format": "json"},
            headers={**HEADERS, "Accept": "application/sparql-results+json"},
            timeout=90,
        )
        r.raise_for_status()
        rows = r.json()["results"]["bindings"]
        if not rows:
            print("  [fail]  wikidata_districts.json: leere Antwort")
            return False
        dest.write_text(r.text, encoding="utf-8")
        print(f"  [ok]    {dest.name} ({len(rows)} rows)")
        return True
    except Exception as exc:
        print(f"  [fail]  wikidata_districts.json: {exc}")
        return False


def main() -> None:
    ensure_dirs()
    fetch_bvr_current_and_historical()
    fetch_geodata()
    fetch_reference_mappings()
    fetch_district_populations()
    print("\nDone fetching raw sources.")


if __name__ == "__main__":
    main()
