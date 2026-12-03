"""Geocode all parsed BVR cooperative banks (2018-2025) to official 5-digit BKG Kreise (AGS)
and 16 Bundesländer, compute derived financial KPIs, and export frontend JSON/GeoJSON bundles."""

from __future__ import annotations

import json
import re
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

RAW_DIR = Path(__file__).resolve().parent / "raw"
PROC_DIR = Path(__file__).resolve().parent / "processed"
PUBLIC_DATA_DIR = Path(__file__).resolve().parent.parent / "public" / "data"

STATE_NAMES: dict[str, str] = {
    "01": "Schleswig-Holstein",
    "02": "Hamburg",
    "03": "Niedersachsen",
    "04": "Bremen",
    "05": "Nordrhein-Westfalen",
    "06": "Hessen",
    "07": "Rheinland-Pfalz",
    "08": "Baden-Württemberg",
    "09": "Bayern",
    "10": "Saarland",
    "11": "Berlin",
    "12": "Brandenburg",
    "13": "Mecklenburg-Vorpommern",
    "14": "Sachsen",
    "15": "Sachsen-Anhalt",
    "16": "Thüringen",
}

# Historical AGS reforms in GeoNames vs current 400 BKG Kreise
AGS_REMAP: dict[str, str] = {
    "16056": "16063",  # Eisenach merged into Wartburgkreis (2021)
    "03152": "03159",  # Göttingen old -> Göttingen new
    "03156": "03159",  # Osterode am Harz -> Göttingen
    "05354": "05334",  # Kreis Aachen -> Städteregion Aachen
    "05313": "05334",  # Stadt Aachen -> Städteregion Aachen
    "03253": "03241",  # Landkreis Hannover -> Region Hannover
    "03201": "03241",  # Stadt Hannover -> Region Hannover
}

# Explicit manual overrides for ambiguous or abbreviated bank headquarters (Ort or (Ort, Name-substring))
MANUAL_ORT_TO_AGS: dict[str, str] = {
    "frankfurt": "06412",
    "frankfurt a.m.": "06412",
    "frankfurt am main": "06412",
    "frankfurt/main": "06412",
    "frankfurt (oder)": "12053",
    "münster": "05515",
    "münster/westf.": "05515",
    "münchen": "09162",
    "köln": "05315",
    "düsseldorf": "05111",
    "stuttgart": "08111",
    "berlin": "11000",
    "hamburg": "02000",
    "bremen": "04011",
    "hannover": "03241",
    "nürnberg": "09564",
    "karlsruhe": "08212",
    "dortmund": "05913",
    "essen": "05113",
    "bochum": "05911",
    "mainz": "07315",
    "darmstadt": "06411",
    "gießen": "06531",
    "bielefeld": "05711",
    "paderborn": "05774",
    "augsburg": "09761",
    "freiburg": "08311",
    "freiburg im breisgau": "08311",
    "freiburg i.br.": "08311",
    "regensburg": "09362",
    "würzburg": "09663",
    "mannheim": "08222",
    "heidelberg": "08221",
    "ulm": "08421",
    "kiel": "01002",
    "lübeck": "01003",
    "rostock": "13003",
    "dresden": "14612",
    "leipzig": "14713",
    "chemnitz": "14511",
    "erfurt": "16051",
    "magdeburg": "15003",
    "halle": "15002",
    "halle (saale)": "15002",
    "halle/saale": "15002",
    "potsdam": "12054",
    "saarbrücken": "10041",
    "kassel": "06611",
    "wiesbaden": "06414",
    "koblenz": "07111",
    "trier": "07211",
    "oldenburg": "03403",
    "osnabrück": "03404",
    "braunschweig": "03101",
    "göttingen": "03159",
    "aachen": "05334",
    "bonn": "05314",
    "krefeld": "05114",
    "wuppertal": "05124",
    "mönchengladbach": "05116",
    "duisburg": "05112",
    "oberhausen": "05119",
    "hagen": "05914",
    "hamm": "05915",
    "heilbronn": "08121",
    "pforzheim": "08231",
    "reutlingen": "08415",
    "ludwigsburg": "08118",
    "esslingen": "08116",
    "tübingen": "08416",
    "konstanz": "08335",
    "offenburg": "08317",
    "villingen-schwenningen": "08326",
    "rosenheim": "09163",
    "ingolstadt": "09161",
    "landshut": "09261",
    "passau": "09262",
    "bamberg": "09461",
    "bayreuth": "09462",
    "coburg": "09463",
    "erlangen": "09562",
    "fürth": "09563",
    "aschaffenburg": "09661",
    "schweinfurt": "09662",
    "kempten": "09763",
    "kempten (allgäu)": "09763",
    "memmingen": "09764",
    "weiden": "09363",
    "weiden i.d.opf.": "09363",
    "weiden in der oberpfalz": "09363",
    "amberg": "09361",
    "ansbach": "09561",
    "straubing": "09263",
    "hof": "09464",
    "speyer": "07318",
    "worms": "07319",
    "kaiserslautern": "07312",
    "ludwigshafen": "07314",
    "ludwigshafen am rhein": "07314",
    "neustadt a.d.weinstraße": "07316",
    "neustadt an der weinstraße": "07316",
    "neustadt/weinstraße": "07316",
    "neustadt a.d.aisch": "09575",
    "neustadt an der aisch": "09575",
    "neustadt b.coburg": "09473",
    "neustadt a.rbge.": "03241",
    "neustadt am rübenberge": "03241",
    "bad neustadt": "09673",
    "bad neustadt a.d.saale": "09673",
    "bad neustadt a. d. saale": "09673",
    "st. wendel": "10046",
    "st. ingbert": "10045",
    "st. georgen": "08326",
    "schw. hall": "08127",
    "schwäbisch hall": "08127",
    "schw. gmünd": "08136",
    "schwäbisch gmünd": "08136",
    "lingen (ems)": "03454",
    "lingen": "03454",
    "emden": "03402",
    "wilhelmshaven": "03405",
    "delmenhorst": "03401",
    "wolfsburg": "03103",
    "salzgitter": "03102",
    "flensburg": "01001",
    "neumünster": "01004",
    "schwerin": "13004",
    "dessau-roßlau": "15001",
    "cottbus": "12052",
    "brandenburg an der havel": "12051",
    "brandenburg": "12051",
    "jena": "16053",
    "gera": "16052",
    "weimar": "16055",
    "suhl": "16054",
    "eisenach": "16063",
    "freudenstadt": "08237",
    "offenbach": "06413",
    "offenbach am main": "06413",
    "hanau": "06435",
    "marburg": "06534",
    "fulda": "06631",
    "wetzlar": "06532",
    "limburg": "06533",
    "limburg a.d.lahn": "06533",
    "limburg an der lahn": "06533",
    "siegen": "05970",
    "iserlohn": "05962",
    "lüdenscheid": "05962",
    "recklinghausen": "05562",
    "gelsenkirchen": "05513",
    "bottrop": "05512",
    "herne": "05916",
    "leverkusen": "05316",
    "solingen": "05122",
    "remscheid": "05120",
    "mülheim an der ruhr": "05117",
    "mülheim": "05117",
    "neuss": "05162",
    "bocholt": "05554",
    "borken": "05554",
    "kleve": "05154",
    "wesel": "05170",
    "gütersloh": "05754",
    "minden": "05770",
    "detmold": "05766",
    "herford": "05758",
    "arnsberg": "05958",
    "meschede": "05958",
    "soest": "05974",
    "lippstadt": "05974",
    "unna": "05978",
    "witten": "05954",
    "olpe": "05966",
    "gummersbach": "05374",
    "bergisch gladbach": "05378",
    "siegburg": "05382",
    "euskirchen": "05366",
    "düren": "05358",
    "heinsberg": "05370",
    "viersen": "05166",
    "mettmann": "05158",
    "warendorf": "05570",
    "coesfeld": "05558",
    "steinfurt": "05566",
    "rheine": "05566",
    "ibbenbüren": "05566",
    "höxter": "05762",
    "bad oeynhausen": "05770",
    "bad salzuflen": "05766",
    "bad mergentheim": "08128",
    "bad kissingen": "09672",
    "bad tölz": "09173",
    "bad reichenhall": "09172",
    "bad aibling": "09187",
    "bad homburg": "06434",
    "bad homburg v.d.höhe": "06434",
    "bad nauheim": "06440",
    "bad kreuznach": "07133",
    "bad neuenahr-ahrweiler": "07131",
    "bad dürkheim": "07332",
    "bad hersfeld": "06632",
    "bad wildungen": "06635",
    "bad oldesloe": "01062",
    "bad segeberg": "01060",
    "bad schwartau": "01055",
    "bad pyrmont": "03252",
    "bad harzburg": "03153",
    "bad bentheim": "03456",
    "bad zwischenahn": "03451",
    "bad honnef": "05382",
    "bad säckingen": "08337",
    "bad krozingen": "08315",
    "bad waldsee": "08436",
    "bad saulgau": "08437",
    "bad wörishofen": "09778",
    "bad windsheim": "09575",
    "bad staffelstein": "09478",
    "bad kötzting": "09372",
    "bad brückenau": "09672",
    "bad vilbel": "06440",
    "bad soden": "06436",
    "bad camberg": "06533",
    "bad berleburg": "05970",
    "bad driburg": "05762",
    "bad lippspringe": "05774",
    "bad münder": "03252",
    "bad lauterberg": "03159",
    "bad gandersheim": "03155",
    "bad bergzabern": "07337",
    "bad marienberg": "07143",
    "bad ems": "07141",
    "bad sobernheim": "07133",
    "bad urach": "08415",
    "bad schussenried": "08426",
    "bad rappenau": "08125",
    "bad friedrichshall": "08125",
    "bad liebenzell": "08235",
    "bad dürrheim": "08326",
    "bad bellingen": "08336",
    "bad buchau": "08426",
    "bad gögging": "09273",
    "bad birnbach": "09277",
    "bad griesbach": "09275",
    "bad füssing": "09275",
    "bad wiessee": "09182",
    "bad endorf": "09187",
    "bad feilnbach": "09187",
    "bad grönenbach": "09778",
    "bad hindelang": "09780",
    "bad kohlgrub": "09180",
    "bad abbach": "09273",
    "bad bocklet": "09672",
    "bad königshofen": "09673",
    "bad langensalza": "16064",
    "bad salzungen": "16063",
    "bad blankenburg": "16073",
    "bad lobenstein": "16075",
    "bad frankenhausen": "16065",
    "bad belzig": "12069",
    "bad freienwalde": "12064",
    "bad liebenwerda": "12062",
    "bad doberan": "13072",
    "bad schandau": "14628",
    "bad lausick": "14729",
    "bad düben": "14730",
    "bad schmiedeberg": "15091",
    "bad dürrenberg": "15088",
    "bad orb": "06435",
    "bad soden-salmünster": "06435",
    "bad schwalbach": "06439",
    "bad könig": "06437",
    "bad arolsen": "06635",
    "bad sooden-allendorf": "06636",
    "bad bramstedt": "01060",
    "bad münder am deister": "03252",
    "bad iburg": "03459",
    "bad rothenfelde": "03459",
    "bad essen": "03459",
    "bad laer": "03459",
    "bad bevensen": "03360",
    "bad fallingbostel": "03358",
    "bad nenndorf": "03257",
    "bad salzdetfurth": "03254",
    "bad sachsa": "03159",
    "bad karlshafen": "06633",
    "bad zwesten": "06634",
    "bad endbach": "06534",
    "bad laasphe": "05970",
    "bad sassendorf": "05974",
    "bad westernkotten": "05974",
    "bad walgern": "05570",
    "bad wüsten": "05766",
    "bad münstereifel": "05366",
    "bad bertrich": "07135",
    "bad breisig": "07131",
    "bad hönningen": "07138",
    "bad schönborn": "08215",
    "bad herrenalb": "08235",
    "bad wildbad": "08235",
    "bad teinach-zavelstein": "08235",
    "bad peterstal-griesbach": "08317",
    "bad rippoldsau-schapbach": "08237",
    "bad wurzach": "08436",
    "bad ditzenbach": "08117",
    "bad boll": "08117",
    "bad überkingen": "08117",
    "bad wimpfen": "08125",
    "bad steinberg": "09475",
    "bad steben": "09475",
    "bad berneck": "09472",
    "bad alexandersbad": "09479",
    "bad rodach": "09473",
    "bad heilbrunn": "09173",
    "bad bayersoien": "09180",
    "bad neustadt a.d. saale": "09673",
    "neumarkt": "09373",
    "neumarkt i.d.opf.": "09373",
    "neumarkt in der oberpfalz": "09373",
    "neumarkt-sankt veit": "09183",
    "st. goar": "07140",
    "st. blasien": "08337",
    "st. peter": "08315",
    "st. peter-ording": "01054",
    "st. michaelisdonn": "01051",
    "st. augustin": "05382",
    "st. leon-rot": "08226",
    "st. märgen": "08315",
    "st. wolfgang": "09177",
    "st. englmar": "09278",
    "st. oswald": "09272",
    "alxing": "09175",
    "fürstenwalde": "12067",
    "hartkirchen": "09275",
    "hartkirchen, stadtgemeinde pocking": "09275",
    "klein-berssen": "03454",
    "landau (pfalz)": "07313",
    "landau/pfalz": "07313",
    "lauenburg": "01053",
    "seebruck": "09189",
    "sylt/keitum": "01054",
    "viehhausen": "09375",
    "wiesedermeer": "03462",
    "wyhl": "08316",
    # Ortsangaben mit Zusatz, deren Grundname sonst einem gleichnamigen Ort zugeordnet würde
    "halle (westf.)": "05754",
    "halle/westf.": "05754",
    "hamm/sieg": "07132",
    "borken/hess.": "06634",
    "lauterbach (hess.)": "06535",
    "lauterbach (hessen)": "06535",
    "lauterbach/hess.": "06535",
    "neustadt/wied": "07138",
    "taufkirchen/vils": "09177",
    "haag i. ob.": "09183",
    "lauf a. d. pegn.": "09574",
    "ebersbach-neugersdorf": "14626",
    # Mehrdeutige Ortsnamen, bei denen der Genossenschaftsbank-Sitz eindeutig ist
    "ehingen": "08425",   # Ehingen (Donau), nicht Ehingen (Mittelfranken)
    "lahr": "08317",      # Lahr/Schwarzwald, nicht Lahr (Eifel)
    "greven": "05566",    # Greven (Westf.), nicht Greven (Mecklenburg)
    "gronau": "05554",    # Gronau (Westf.), nicht Gronau (Leine)
    "rhede": "05554",     # Rhede (Westf.), nicht Rhede (Ems)
    "husum": "01054",     # Husum (Nordfriesland), nicht Husum (Nienburg)
    "leezen": "01060",    # Leezen (Segeberg), nicht Leezen (Mecklenburg)
    "mölln": "01053",     # Mölln (Lauenburg), nicht Mölln (Seenplatte)
}

# Sitz-Korrekturen, die nur zusammen mit dem Banknamen eindeutig sind: (Ort, Teilstring im Banknamen) -> AGS.
# Jeder Eintrag ist gegen den tatsächlichen Hauptsitz geprüft (Bank-Website / BIC-Verzeichnis).
BANK_AGS_OVERRIDES: list[tuple[str, str, str]] = [
    ("halle", "westf", "05754"),                       # Volksbank Halle/Westf. -> Kreis Gütersloh
    ("hamm", "hamm/sieg", "07132"),                    # Volksbank Hamm/Sieg (auch mit Ortsangabe "Hamm")
    ("neustadt", "raiffeisenbank neustadt eg", "07138"),  # Neustadt (Wied); nicht "Neustadt-Vohenstrauß"
    ("brühl", "rhein-erft", "05362"),                  # Brühl (Rheinland)
    ("brühl", "brühler bank", "05362"),                # Brühler Bank, Tiergartenstraße, 50321 Brühl
    ("elsdorf", "erft", "05362"),                      # Volksbank Erft, Elsdorf (Rheinland)
    ("neuhausen", "filder", "08116"),                  # Neuhausen auf den Fildern
    ("rimbach", "weschnitztal", "06431"),              # Rimbach (Odenwald), Kreis Bergstraße
    ("wald", "görisried", "09777"),                    # Wald (Ostallgäu)
    ("hermsdorf", "hermsdorfer kreuz", "16074"),       # Hermsdorf (Thüringen)
    ("eisenberg", "volksbank eisenberg", "16074"),     # Eisenberg (Thüringen)
    ("freudenberg", "niederfischbach", "05970"),       # Freudenberg (Siegerland)
    ("dettingen", "dettinger bank", "08415"),          # Dettingen an der Erms (Karlstraße 74)
    ("senden", "volksbank senden", "05558"),           # Senden (Westf.), Kreis Coesfeld
    ("rosenberg", "kirnau", "08225"),                  # Rosenberg (Baden), Neckar-Odenwald-Kreis
    ("rottenburg", "pfeffenhausen", "09274"),          # Rottenburg a.d. Laaber, Landkreis Landshut
    ("mühlhausen", "ebrachgrund", "09572"),            # Mühlhausen (Mittelfranken), Erlangen-Höchstadt
    ("rottenburg", "ammergäu", "08416"),               # Rottenburg am Neckar
    # Geprüfte Fälle, die sonst nur per Gleichstand (Reihenfolge der GeoNames-Datei) entschieden würden
    ("aschau", "samerberg", "09187"),
    ("ascheberg", "ascheberg", "05558"),
    ("bechhofen", "bechhofen", "09571"),
    ("beilstein", "ilsfeld", "08125"),
    ("dornburg", "langendernbach", "06533"),
    ("erlenbach", "raiffeisenbank erlenbach", "08125"),
    ("eurasburg", "beuerberg", "09173"),
    ("falkenstein", "falkenstein-wörth", "09372"),
    ("fischbach", "nahe", "07134"),
    ("gemünden", "spar-u.kredit-bank", "06635"),         # Gemünden (Wohra), Waldeck-Frankenberg (Ortsangabe ab 2024)
    ("hardt", "aichhalden", "08325"),
    ("heilbronn-biberach", "böllingertal", "08121"),
    ("heimbach", "volksbank heimbach", "05358"),
    ("holzkirchen", "otterfing", "09182"),
    ("hude", "ganderkesee", "03458"),
    ("krautheim", "volksbank krautheim", "08126"),
    ("langen", "dreieich", "06438"),
    ("leonberg", "strohgäu", "08115"),
    ("limbach", "volksbank limbach", "08225"),
    ("münchen-forstenried", "münchen-süd", "09162"),
    ("petersberg", "biebergrund", "06631"),
    ("reichelsheim", "horlofftal", "06440"),
    ("rodenbach", "raiffeisenbank", "06435"),
    ("simmern", "volksbank", "07140"),
    ("wangen", "raiffeisenbank wangen", "08117"),      # 73117 Wangen (Kreis Göppingen)
    ("westhausen", "westhausen", "08136"),
    ("winsen", "lüneburger heide", "03353"),
    ("winterbach", "winterbacher bank", "08119"),
]


def norm(s: str) -> str:
    s = s.strip().lower()
    s = s.replace("ß", "ss")
    s = re.sub(r"\s+", " ", s)
    return s


MANUAL_ORT_NORM: dict[str, str] = {norm(k): v for k, v in MANUAL_ORT_TO_AGS.items()}
BANK_AGS_OVERRIDES_NORM: list[tuple[str, str, str]] = [(norm(o), norm(n), a) for o, n, a in BANK_AGS_OVERRIDES]

# Diagnose: Zuordnungen, die nicht eindeutig waren (Gleichstand o. ä.) – werden am Ende ausgegeben.
AMBIGUOUS_RESOLUTIONS: list[tuple[str, str, str, list[str]]] = []


def clean_ort_variants(ort: str) -> list[str]:
    """Generate normalized candidate names for a German town/city string."""
    raw = ort.strip()
    variants: list[str] = [raw]
    # Expand common BVR German abbreviations
    repls = [
        (r"\ba\.\s*M\.?$", "am Main"),
        (r"\ba\.\s*d\.\s*", "an der "),
        (r"\ba\.\s*", "am "),
        (r"\bi\.\s*d\.\s*", "in der "),
        (r"\bi\.\s*", "im "),
        (r"\bb\.\s*", "bei "),
        (r"\bv\.\s*d\.\s*", "vor der "),
        (r"\bObb\.?$", "Oberbayern"),
        (r"\bNdb\.?$", "Niederbayern"),
        (r"\bOPf\.?$", "Oberpfalz"),
        (r"\bOfr\.?$", "Oberfranken"),
        (r"\bMfr\.?$", "Mittelfranken"),
        (r"\bUfr\.?$", "Unterfranken"),
        (r"\bSchw\.?$", "Schwaben"),
        (r"\bWestf\.?$", "Westfalen"),
        (r"\bRhld\.?$", "Rheinland"),
        (r"\bHolst\.?$", "Holstein"),
        (r"\bWürtt\.?$", "Württemberg"),
        (r"\bAllg\.?$", "Allgäu"),
        (r"\bBay\.?$", "Bayern"),
        (r"\bSt\.\s*", "Sankt "),
        (r"\bSchw\.\s*", "Schwäbisch "),
    ]
    cur = raw
    for pat, rep in repls:
        nxt = re.sub(pat, rep, cur, flags=re.I)
        if nxt != cur:
            cur = nxt
            variants.append(cur)
    # Strip parenthetical or comma/slash suffixes as fallback
    for sep in (" (", ",", "/", " - "):
        if sep in raw:
            variants.append(raw.split(sep)[0].strip())
    # Also strip trailing abbreviations like "a.M.", "i.Br.", "a.d.R."
    stripped = re.sub(r"\s+(a\.|i\.|b\.|v\.|am|an|im|in|bei|ob|vor|unter)\b.*$", "", raw, flags=re.I).strip()
    if stripped and len(stripped) >= 3:
        variants.append(stripped)
    return list(dict.fromkeys(v for v in variants if v))


def round_coords(obj: Any, decimals: int = 4) -> Any:
    if isinstance(obj, list):
        if obj and isinstance(obj[0], (int, float)):
            return [round(x, decimals) for x in obj]
        return [round_coords(x, decimals) for x in obj]
    return obj


def load_bkg_geodata() -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]], dict[str, Any], dict[str, Any]]:
    kreise_raw = json.loads((RAW_DIR / "geo" / "bkg_vg2500_kreise.geojson").read_text(encoding="utf-8"))
    laender_raw = json.loads((RAW_DIR / "geo" / "bkg_vg2500_laender.geojson").read_text(encoding="utf-8"))

    kreise_meta: dict[str, dict[str, Any]] = {}
    kreise_features = []
    for f in kreise_raw["features"]:
        p = f["properties"]
        ags = str(p["ags"]).zfill(5)
        sn_l = str(p["sn_l"]).zfill(2)
        kreise_meta[ags] = {
            "id": ags,
            "name": p["gen"],
            "type": p["bez"],
            "stateCode": sn_l,
            "stateName": STATE_NAMES.get(sn_l, p.get("lkz", "")),
        }
        kreise_features.append(
            {
                "type": "Feature",
                "id": ags,
                "properties": {
                    "id": ags,
                    "name": p["gen"],
                    "type": p["bez"],
                    "stateCode": sn_l,
                    "stateName": STATE_NAMES.get(sn_l, ""),
                },
                "geometry": {
                    "type": f["geometry"]["type"],
                    "coordinates": round_coords(f["geometry"]["coordinates"], 4),
                },
            }
        )

    laender_meta: dict[str, dict[str, Any]] = {}
    laender_features = []
    for f in laender_raw["features"]:
        p = f["properties"]
        if p.get("gf") != 9:
            continue
        ags = str(p["ags"]).zfill(2)
        laender_meta[ags] = {
            "id": ags,
            "name": p["gen"],
            "type": "Bundesland",
            "stateCode": ags,
            "stateName": p["gen"],
        }
        laender_features.append(
            {
                "type": "Feature",
                "id": ags,
                "properties": {
                    "id": ags,
                    "name": p["gen"],
                    "type": "Bundesland",
                    "stateCode": ags,
                    "stateName": p["gen"],
                },
                "geometry": {
                    "type": f["geometry"]["type"],
                    "coordinates": round_coords(f["geometry"]["coordinates"], 4),
                },
            }
        )

    return (
        kreise_meta,
        laender_meta,
        {"type": "FeatureCollection", "features": kreise_features},
        {"type": "FeatureCollection", "features": laender_features},
    )


def load_populations(valid_ags: set[str]) -> dict[str, int]:
    """Load district population from Wikidata P440/P1082 with clean fallbacks."""
    wd = json.loads((RAW_DIR / "ref" / "wikidata_districts.json").read_text(encoding="utf-8"))
    # Je Kreis: (exakter AGS-Treffer?, Stichtag, Einwohner). Bevorzugt wird der aktuelle Kreis selbst
    # (nicht ein per AGS_REMAP zugeordneter Altkreis) und davon der jüngste Stichtag. Ältere Rohdaten
    # ohne Stichtag (Spalte popDate fehlt) fallen auf den Maximalwert zurück.
    candidates: dict[str, list[tuple[int, str, int]]] = defaultdict(list)
    for row in wd["results"]["bindings"]:
        raw_ags = row["ags"]["value"].strip().zfill(5)
        ags = AGS_REMAP.get(raw_ags, raw_ags)
        if ags in valid_ags and "pop" in row:
            try:
                val = int(float(row["pop"]["value"]))
            except ValueError:
                continue
            if val > 10000:
                date = row.get("popDate", {}).get("value", "")[:10]
                candidates[ags].append((1 if raw_ags == ags else 0, date, val))
    result: dict[str, int] = {}
    chosen_dates: dict[str, int] = defaultdict(int)
    for ags, vals in candidates.items():
        best = max(vals)  # exakter AGS > jüngster Stichtag > größter Wert
        result[ags] = best[2]
        chosen_dates[best[1][:4] or "ohne Datum"] += 1
    print(f"  Einwohner-Stichtage (Jahr: Anzahl Kreise): {dict(sorted(chosen_dates.items()))}")

    # Known Destatis fallbacks for any Kreise missing in Wikidata
    fallback_pops = {
        "02000": 1910160,  # Hamburg
        "11000": 3782202,  # Berlin
        "04011": 577026,   # Bremen
        "04012": 114677,   # Bremerhaven
        "16063": 158900,   # Wartburgkreis (incl. Eisenach)
        "03159": 328074,   # Göttingen
        "05334": 562651,   # Städteregion Aachen
        "03241": 1174444,  # Region Hannover
        "10041": 333427,   # Regionalverband Saarbrücken
    }
    for ags, val in fallback_pops.items():
        if ags in valid_ags and (ags not in result or result[ags] < 20000):
            result[ags] = val

    # Check if any still missing; fill with median if needed and log
    missing = [a for a in valid_ags if a not in result]
    if missing:
        print(f"  [warn] {len(missing)} Kreise missing population in Wikidata: {missing[:10]}")
        for a in missing:
            result[a] = 150000
    return result


def build_geonames_index(valid_ags: set[str], kreise_meta: dict[str, dict[str, Any]]) -> dict[str, list[dict[str, str]]]:
    """Index GeoNames DE places by normalized place name -> list of {ags, state, kreis, place}."""
    idx: dict[str, list[dict[str, str]]] = defaultdict(list)
    seen: dict[str, set[str]] = defaultdict(set)

    # First index official Kreis names directly
    for ags, meta in kreise_meta.items():
        k = norm(meta["name"])
        if ags not in seen[k]:
            seen[k].add(ags)
            idx[k].append(
                {
                    "ags": ags,
                    "state": meta["stateName"],
                    "kreis": meta["name"],
                    "place": meta["name"],
                    "isKreisCenter": "1",
                }
            )

    with open(RAW_DIR / "ref" / "geonames_DE.txt", encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 9:
                continue
            place = parts[2].strip()
            state = parts[3].strip()
            kreis = parts[7].strip()
            raw_ags = parts[8].strip()
            if not raw_ags or not place:
                continue
            ags = AGS_REMAP.get(raw_ags.zfill(5), raw_ags.zfill(5))
            if ags not in valid_ags:
                continue

            # Add full place and base place (before comma/paren)
            keys = {norm(place)}
            if "," in place:
                keys.add(norm(place.split(",")[0]))
            if " (" in place:
                keys.add(norm(place.split(" (")[0]))

            for k in keys:
                if ags not in seen[k]:
                    seen[k].add(ags)
                    idx[k].append(
                        {
                            "ags": ags,
                            "state": state,
                            "kreis": kreis,
                            "place": place,
                            "isKreisCenter": "0",
                        }
                    )
    return idx


def disambiguate_candidates(
    name: str, ort: str, candidates: list[dict[str, str]], kreise_meta: dict[str, dict[str, Any]]
) -> str:
    if len(candidates) == 1:
        return candidates[0]["ags"]

    ctx = norm(f"{name} {ort}")
    # Regional hints commonly found in VR-Bank names or Ort strings
    state_hints = {
        "09": ("bayern", "bayerisch", "franken", "fränkisch", "allgäu", "oberpfalz", "opf", "obb", "ndb", "oberbayern", "niederbayern", "schwaben", "chiemgau", "isar", "inn", "lech", "donau-ries", "rhön", "main-spessart", "steigerwald", "altmühl", "fichtelgebirge", "amberg", "bamberger", "bayreuth", "coburg", "passau", "regensburg", "rottal", "straubing", "cham", "starnberg", "erding", "dachau", "freising", "rosenheim", "traunstein", "weilheim", "mühldorf", "altötting", "pfaffenhofen", "kelheim", "neumarkt", "forchheim", "kulmbach", "lichtenfels", "haßberge", "kitzingen", "miltenberg", "unterallgäu", "oberallgäu", "ostallgäu", "lindau", "günzburg", "dillingen", "donauwörth"),
        "08": ("baden", "württemberg", "schwarzwald", "kraichgau", "hohenlohe", "bodensee", "alb", "neckar", "fils", "rems", "enztal", "ortenau", "breisgau", "markgräfler", "hegau", "linzgau", "oberschwaben", "stromberg", "zabergäu", "stuttgart", "karlsruhe", "kurpfalz", "tauber", "jagst", "kocher", "murr", "schönbuch", "gäu", "kinzigtal", "kaiserstuhl", "bauland", "odenwald", "ulmer", "heuberg", "zoller"),
        "05": ("westfalen", "westf", "rheinland", "rhld", "münsterland", "sauerland", "siegerland", "owl", "ostwestfalen", "lippe", "ruhr", "bergisch", "niederrhein", "eifel", "emscher", "hellweg", "tecklenburger", "borken", "bocholt", "paderborn", "bielefeld", "dortmund", "essen", "köln", "bonn", "aachen", "krefeld", "wuppertal", "kleve", "wesel", "recklinghausen", "soest", "unna", "olpe", "düren", "heinsberg", "viersen", "mettmann", "warendorf", "coesfeld", "steinfurt", "gütersloh", "minden", "herford", "höxter"),
        "06": ("hessen", "hessisch", "taunus", "wetterau", "vogelsberg", "lahn", "dill", "kinzig", "main-taunus", "rheingau", "bergstraße", "waldeck", "schwalm", "eder", "fulda", "marburg", "gießen", "kassel", "darmstadt", "frankfurt", "wiesbaden", "offenbach", "hanau", "limburg", "wetzlar", "hersfeld", "odenwald"),
        "07": ("pfalz", "pfälz", "rheinhessen", "mosel", "hunsrück", "westerwald", "nahe", "ahr", "mittelrhein", "weinstraße", "südpfalz", "westpfalz", "vorderpfalz", "eifel", "mainz", "koblenz", "trier", "worms", "speyer", "kaiserslautern", "ludwigshafen", "neuwied", "mayen", "cochem", "bitburg", "daun", "wittlich", "simmern", "alzey", "bingen", "bad kreuznach", "idar-oberstein", "kusel", "pirmasens", "zweibrücken", "landau", "germersheim"),
        "03": ("niedersachsen", "ostfries", "emsland", "oldenburg", "weser-ems", "weserbergland", "lüneburg", "heide", "harz", "wendland", "grafschaft", "ammeerland", "ammerland", "cloppenburg", "vechta", "osnabrück", "stade", "cuxhaven", "celle", "gifhorn", "peine", "hildesheim", "hameln", "nienburg", "verden", "rotenburg", "soltau", "uelzen", "harburg", "diepholz", "schaumburg", "holzminden", "northeim", "goslar", "wolfenbüttel", "helmstedt", "leer", "aurich", "wittmund", "friesland", "wesermarsch", "braunschweig", "hannover", "göttingen", "wolfsburg"),
        "01": ("schleswig", "holstein", "nordfries", "dithmarschen", "stormarn", "steinburg", "segeberg", "pinneberg", "plön", "rendsburg", "eckernförde", "lauenburg", "ostholstein", "flensburg", "kiel", "lübeck", "neumünster", "angeln", "eider", "sylt", "föhr", "fehmarn"),
        "10": ("saar", "saarland", "saarbrücken", "saarlouis", "merzig", "neunkirchen", "homburg", "st. wendel"),
        "14": ("sachsen", "sächsisch", "erzgebirge", "vogtland", "lausitz", "elbtal", "meißen", "dresden", "leipzig", "chemnitz", "zwickau", "bautzen", "görlitz", "pirna", "freiberg", "mittelsachsen", "nordsachsen"),
        "15": ("sachsen-anhalt", "altmark", "börde", "harz", "anhalt", "mansfeld", "saalekreis", "burgenland", "jerichow", "stendal", "wittenberg", "magdeburg", "halle", "dessau"),
        "16": ("thüringen", "thüring", "eichsfeld", "kyffhäuser", "unstrut", "ilm", "saalfeld", "gera", "erfurt", "jena", "weimar", "gotha", "eisenach", "suhl", "meiningen", "sonneberg", "nordhausen", "altenburg", "greiz"),
        "12": ("brandenburg", "uckermark", "prignitz", "havelland", "barnim", "oder", "spree", "teltow", "fläming", "dahme", "elbe-elster", "oberhavel", "ostprignitz", "potsdam", "cottbus"),
        "13": ("mecklenburg", "vorpommern", "rügen", "usedom", "rostock", "schwerin", "neubrandenburg", "stralsund", "greifswald", "wismar", "güstrow", "ludwigslust", "parchim", "demmin", "müritz"),
    }

    state_hints["06"] = state_hints["06"] + ("hess",)

    def has_word_prefix(keyword: str) -> bool:
        # Hinweis muss am Wortanfang stehen ("inn" trifft "Rottal-Inn", aber nicht "Gewinn");
        # Hinweise werden wie der Kontext normalisiert (ß -> ss), sonst greifen sie nie.
        return re.search(r"(?<![a-z0-9äöü])" + re.escape(norm(keyword)), ctx) is not None

    scored: list[tuple[int, str]] = []
    for c in candidates:
        ags = c["ags"]
        meta = kreise_meta[ags]
        score = 0
        # Direct match of Kreis name in bank name or ort
        k_norm = norm(meta["name"])
        if len(k_norm) >= 4 and k_norm in ctx:
            score += 50
        # Direct match of state name
        s_norm = norm(meta["stateName"])
        if s_norm in ctx:
            score += 30
        # State regional hints
        for kw in state_hints.get(meta["stateCode"], ()):
            if has_word_prefix(kw):
                score += 18
        # Prefer kreisfreie Stadt or exact Kreis center when Ort == Kreis name
        if c.get("isKreisCenter") == "1":
            score += 12
        if meta["type"] == "Kreisfreie Stadt" and norm(ort) == k_norm:
            score += 10
        scored.append((score, ags))

    best_score = max(s for s, _ in scored)
    winners = [a for s, a in scored if s == best_score]
    if len(set(winners)) > 1:
        # Gleichstand: Ergebnis hängt nur von der Reihenfolge in GeoNames ab -> zur manuellen Prüfung melden
        AMBIGUOUS_RESOLUTIONS.append((name, ort, winners[0], sorted(set(winners))))
    return winners[0]


def resolve_bank_ags(
    bank: dict[str, Any],
    geo_idx: dict[str, list[dict[str, str]]],
    kreise_meta: dict[str, dict[str, Any]],
) -> str | None:
    ort = bank["ort"]
    name = bank["name"]
    n_ort = norm(ort)
    n_name = norm(name)

    # 0. Geprüfte Sitz-Korrekturen für mehrdeutige Ortsnamen (Ort + Bankname)
    for o_key, name_key, ags in BANK_AGS_OVERRIDES_NORM:
        if (n_ort == o_key or n_ort.startswith(o_key + " ") or n_ort.startswith(o_key + "/")) and name_key in n_name:
            return ags

    # 1. Exact manual override check (only when unambiguous — check Neustadt/Münster context first)
    if n_ort in MANUAL_ORT_NORM:
        # Handle "Münster" in Hessen (Raiffeisenbank Münster in Darmstadt-Dieburg) vs Münster/Westf.
        if n_ort == "münster" and "hessen" in norm(name):
            return "06432"
        if n_ort == "hof" and "westerwald" in norm(name):
            return "07143"
        return MANUAL_ORT_NORM[n_ort]

    # 2. Try cleaned variants of Ort against GeoNames index
    for var in clean_ort_variants(ort):
        nv = norm(var)
        if nv in MANUAL_ORT_NORM:
            return MANUAL_ORT_NORM[nv]
        if nv in geo_idx:
            return disambiguate_candidates(name, ort, geo_idx[nv], kreise_meta)

    # 3. Substring / token search against GeoNames (e.g. "Kirchheim unter Teck" vs "Kirchheim/Teck", "Aalen-Wasseralfingen")
    # Split on hyphen or slash and try first/longest parts
    for tok in re.split(r"[-/]", ort):
        nt = norm(tok)
        if len(nt) >= 4 and nt in geo_idx:
            return disambiguate_candidates(name, ort, geo_idx[nt], kreise_meta)

    # 4. Try matching words from the bank name itself against Kreis names
    n_name = norm(name)
    for ags, meta in kreise_meta.items():
        km = norm(meta["name"])
        if len(km) >= 5 and km in n_name:
            return ags

    # 5. Try prefix match in GeoNames for Ort (e.g. "Ehingen (Donau)" vs "Ehingen")
    base = re.sub(r"[^a-zäöüß ]", " ", n_ort).strip()
    if len(base) >= 5:
        matches: list[dict[str, str]] = []
        for k, cands in geo_idx.items():
            if k.startswith(base + " ") or base.startswith(k + " "):
                matches.extend(cands)
        if matches:
            return disambiguate_candidates(name, ort, matches, kreise_meta)

    return None


def compute_year_metrics(
    year: int,
    banks: list[dict[str, Any]],
    population: int,
    prev_metrics: dict[str, Any] | None,
) -> dict[str, Any]:
    bank_count = len(banks)
    bilanz_mio = round(sum(b["bilanzsummeTsd"] for b in banks) / 1000.0, 2)
    einlagen_mio = round(sum(b["einlagenTsd"] for b in banks) / 1000.0, 2)
    spareinlagen_mio = round(sum(b["spareinlagenTsd"] for b in banks) / 1000.0, 2)
    kredite_mio = round(sum(b["krediteTsd"] for b in banks) / 1000.0, 2)

    ldr = round(100.0 * kredite_mio / einlagen_mio, 1) if einlagen_mio > 0 else None
    sparquote = round(100.0 * spareinlagen_mio / einlagen_mio, 1) if einlagen_mio > 0 else None
    avg_bs = round(bilanz_mio / bank_count, 2) if bank_count > 0 else None

    bs_pc = round((bilanz_mio * 1e6) / population, 0) if population > 0 and bank_count > 0 else None
    ein_pc = round((einlagen_mio * 1e6) / population, 0) if population > 0 and bank_count > 0 else None
    kred_pc = round((kredite_mio * 1e6) / population, 0) if population > 0 and bank_count > 0 else None

    yoy_bs = None
    yoy_ein = None
    yoy_kred = None
    if prev_metrics and bank_count > 0:
        if prev_metrics["bilanzsummeMio"] > 0:
            yoy_bs = round(100.0 * (bilanz_mio / prev_metrics["bilanzsummeMio"] - 1.0), 2)
        if prev_metrics["einlagenMio"] > 0:
            yoy_ein = round(100.0 * (einlagen_mio / prev_metrics["einlagenMio"] - 1.0), 2)
        if prev_metrics["krediteMio"] > 0:
            yoy_kred = round(100.0 * (kredite_mio / prev_metrics["krediteMio"] - 1.0), 2)

    return {
        "year": year,
        "bankCount": bank_count,
        "bilanzsummeMio": bilanz_mio,
        "einlagenMio": einlagen_mio,
        "spareinlagenMio": spareinlagen_mio,
        "krediteMio": kredite_mio,
        "loanToDepositRatio": ldr,
        "sparquotePct": sparquote,
        "avgBilanzsummeMio": avg_bs,
        "bilanzsummePerCapita": bs_pc,
        "einlagenPerCapita": ein_pc,
        "kreditePerCapita": kred_pc,
        "yoyBilanzsummePct": yoy_bs,
        "yoyEinlagenPct": yoy_ein,
        "yoyKreditePct": yoy_kred,
    }


def compute_averages(
    records: dict[str, dict[str, Any]], years: list[int], excl_special: bool
) -> dict[str, dict[str, float]]:
    """Bundesweite Vergleichswerte je Jahr.

    - Volumen- und Anzahl-Kennzahlen (additiv): Durchschnitt je Bezirk mit mindestens einem Bank-Hauptsitz
      ("Ø je Bezirk").
    - Quoten, Pro-Kopf-Werte, Ø Institutsgröße und Wachstum: echte Deutschland-Werte aus den Bundessummen
      (z. B. LDR = Σ Kredite ÷ Σ Einlagen, Pro-Kopf = Σ Volumen ÷ Σ Einwohner aller Bezirke).
      Ein ungewichteter Mittelwert der Bezirkswerte würde Bezirke ohne Hauptsitz ignorieren und kleine
      Bezirke überbetonen.
    """
    field = "historyExclSpecial" if excl_special else "history"
    additive_keys = ["bilanzsummeMio", "einlagenMio", "spareinlagenMio", "krediteMio", "bankCount"]
    total_population = sum(rec["population"] for rec in records.values())

    totals_by_year: dict[str, dict[str, float]] = {}
    for yr in years:
        ys = str(yr)
        totals_by_year[ys] = {
            k: sum(float(rec[field][ys][k]) for rec in records.values() if rec[field].get(ys))
            for k in additive_keys
        }

    def growth(cur: float, prev: float | None) -> float | None:
        return round(100.0 * (cur / prev - 1.0), 2) if prev and prev > 0 else None

    out: dict[str, dict[str, float]] = {}
    prev_tot: dict[str, float] | None = None
    for yr in years:
        ys = str(yr)
        tot = totals_by_year[ys]
        row: dict[str, float] = {}
        for mk in additive_keys:
            vals = [
                float(rec[field][ys][mk])
                for rec in records.values()
                if rec[field].get(ys) and rec[field][ys]["bankCount"] > 0
            ]
            if vals:
                row[mk] = round(sum(vals) / len(vals), 2)
        if tot["einlagenMio"] > 0:
            row["loanToDepositRatio"] = round(100.0 * tot["krediteMio"] / tot["einlagenMio"], 1)
            row["sparquotePct"] = round(100.0 * tot["spareinlagenMio"] / tot["einlagenMio"], 1)
        if tot["bankCount"] > 0:
            row["avgBilanzsummeMio"] = round(tot["bilanzsummeMio"] / tot["bankCount"], 2)
        if total_population > 0:
            row["bilanzsummePerCapita"] = round(tot["bilanzsummeMio"] * 1e6 / total_population, 0)
            row["einlagenPerCapita"] = round(tot["einlagenMio"] * 1e6 / total_population, 0)
            row["kreditePerCapita"] = round(tot["krediteMio"] * 1e6 / total_population, 0)
        if prev_tot is not None:
            for key, src in (("yoyBilanzsummePct", "bilanzsummeMio"), ("yoyEinlagenPct", "einlagenMio"), ("yoyKreditePct", "krediteMio")):
                g = growth(tot[src], prev_tot[src])
                if g is not None:
                    row[key] = g
        out[ys] = row
        prev_tot = tot
    return out


def main() -> None:
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    kreise_meta, laender_meta, kreise_geo, laender_geo = load_bkg_geodata()
    valid_ags = set(kreise_meta.keys())
    populations = load_populations(valid_ags)
    geo_idx = build_geonames_index(valid_ags, kreise_meta)

    parsed_banks = json.loads((PROC_DIR / "parsed_bvr_banks.json").read_text(encoding="utf-8"))
    benchmarks = json.loads((PROC_DIR / "national_benchmarks.json").read_text(encoding="utf-8"))

    board_comp_path = Path(__file__).resolve().parent / "board_compensation.json"
    board_comp_entries: list[dict[str, Any]] = (
        json.loads(board_comp_path.read_text(encoding="utf-8")) if board_comp_path.exists() else []
    )

    def lookup_board_comp(bank_name: str, yr: int) -> dict[str, Any] | None:
        low = bank_name.lower()
        for entry in board_comp_entries:
            if any(sub in low for sub in entry["matchSubstrings"]):
                recs = entry["records"]
                # Prefer exact year match; if viewing 2025 and only 2024 is published yet, show 2024 clearly tagged
                exact = next((r for r in recs if r["year"] == yr), None)
                chosen = exact
                if chosen is None and yr == 2025:
                    chosen = next((r for r in recs if r["year"] == 2024), None)
                if chosen is not None:
                    total = int(chosen["boardTotalEur"])
                    cnt = int(chosen["boardMemberCount"])
                    return {
                        "totalEur": total,
                        "memberCount": cnt,
                        "avgPerMemberEur": round(total / cnt) if cnt > 0 else None,
                        "reportYear": int(chosen["year"]),
                        "source": chosen["source"],
                    }
        return None

    years = sorted(int(y) for y in parsed_banks.keys() if len(parsed_banks[y]) > 0)
    print(f"Processing {len(years)} years: {years}")

    # Geocode every bank in every year
    kreis_banks: dict[str, dict[int, list[dict[str, Any]]]] = {ags: {y: [] for y in years} for ags in valid_ags}
    land_banks: dict[str, dict[int, list[dict[str, Any]]]] = {sc: {y: [] for y in years} for sc in laender_meta.keys()}

    unmatched: list[tuple[int, str, str]] = []
    total_banks = 0

    for yr in years:
        for b in parsed_banks[str(yr)]:
            total_banks += 1
            ags = resolve_bank_ags(b, geo_idx, kreise_meta)
            if ags is None:
                unmatched.append((yr, b["name"], b["ort"]))
                continue
            state_code = kreise_meta[ags]["stateCode"]
            kreis_banks[ags][yr].append(b)
            land_banks[state_code][yr].append(b)

    print(f"Geocoded {total_banks - len(unmatched)}/{total_banks} bank-year records ({len(unmatched)} unmatched)")
    if unmatched:
        unique_unmatched = sorted(set((o, n) for _, n, o in unmatched))
        print("Unmatched examples (Ort | Name):")
        for o, n in unique_unmatched[:35]:
            print(f"  - {o!r} | {n}")
    if AMBIGUOUS_RESOLUTIONS:
        unique_amb = sorted({(o, n, a, tuple(c)) for n, o, a, c in AMBIGUOUS_RESOLUTIONS})
        print(f"[review] {len(unique_amb)} Zuordnungen mit Gleichstand (bitte prüfen, ggf. BANK_AGS_OVERRIDES ergänzen):")
        for o, n, a, c in unique_amb:
            print(f"  - {o!r} | {n} -> {a} ({kreise_meta[a]['name']}); Kandidaten: {', '.join(c)}")

    # Aggregate Kreise
    kreise_records: dict[str, dict[str, Any]] = {}
    for ags, meta in sorted(kreise_meta.items()):
        pop = populations[ags]
        hist: dict[str, Any] = {}
        hist_excl: dict[str, Any] = {}
        banks_by_year: dict[str, list[dict[str, Any]]] = {}

        prev_all = None
        prev_excl = None
        has_any = False

        for yr in years:
            ys = str(yr)
            blist = sorted(kreis_banks[ags][yr], key=lambda x: x["rank"])
            blist_excl = [x for x in blist if not x["isSupraregional"]]
            if blist:
                has_any = True

            m_all = compute_year_metrics(yr, blist, pop, prev_all)
            m_excl = compute_year_metrics(yr, blist_excl, pop, prev_excl)
            hist[ys] = m_all
            hist_excl[ys] = m_excl
            prev_all = m_all  # YoY immer gegen das unmittelbare Vorjahr (nicht gegen ältere Jahre)
            prev_excl = m_excl

            banks_by_year[ys] = [
                {
                    "rank": b["rank"],
                    "name": b["name"],
                    "ort": b["ort"],
                    "bilanzsummeMio": round(b["bilanzsummeTsd"] / 1000.0, 2),
                    "einlagenMio": round(b["einlagenTsd"] / 1000.0, 2),
                    "spareinlagenMio": round(b["spareinlagenTsd"] / 1000.0, 2),
                    "krediteMio": round(b["krediteTsd"] / 1000.0, 2),
                    "loanToDepositRatio": round(100.0 * b["krediteTsd"] / b["einlagenTsd"], 1)
                    if b["einlagenTsd"] > 0
                    else None,
                    "bankType": b["bankType"],
                    "isSupraregional": b["isSupraregional"],
                    "boardCompensation": lookup_board_comp(b["name"], yr),
                }
                for b in blist
            ]

        kreise_records[ags] = {
            "id": ags,
            "name": meta["name"],
            "type": meta["type"],
            "stateCode": meta["stateCode"],
            "stateName": meta["stateName"],
            "population": pop,
            "hasAnyBankAllYears": has_any,
            "history": hist,
            "historyExclSpecial": hist_excl,
            "banksByYear": banks_by_year,
        }

    # Aggregate Bundesländer
    laender_records: dict[str, dict[str, Any]] = {}
    for sc, meta in sorted(laender_meta.items()):
        pop = sum(populations[a] for a, m in kreise_meta.items() if m["stateCode"] == sc)
        hist = {}
        hist_excl = {}
        banks_by_year = {}
        prev_all = None
        prev_excl = None

        for yr in years:
            ys = str(yr)
            blist = sorted(land_banks[sc][yr], key=lambda x: x["rank"])
            blist_excl = [x for x in blist if not x["isSupraregional"]]

            m_all = compute_year_metrics(yr, blist, pop, prev_all)
            m_excl = compute_year_metrics(yr, blist_excl, pop, prev_excl)
            hist[ys] = m_all
            hist_excl[ys] = m_excl
            prev_all = m_all  # YoY immer gegen das unmittelbare Vorjahr (nicht gegen ältere Jahre)
            prev_excl = m_excl

            # Alle Banken des Bundeslandes (Tabelle und Suche müssen zur angezeigten Bankanzahl passen)
            banks_by_year[ys] = [
                {
                    "rank": b["rank"],
                    "name": b["name"],
                    "ort": b["ort"],
                    "bilanzsummeMio": round(b["bilanzsummeTsd"] / 1000.0, 2),
                    "einlagenMio": round(b["einlagenTsd"] / 1000.0, 2),
                    "spareinlagenMio": round(b["spareinlagenTsd"] / 1000.0, 2),
                    "krediteMio": round(b["krediteTsd"] / 1000.0, 2),
                    "loanToDepositRatio": round(100.0 * b["krediteTsd"] / b["einlagenTsd"], 1)
                    if b["einlagenTsd"] > 0
                    else None,
                    "bankType": b["bankType"],
                    "isSupraregional": b["isSupraregional"],
                    "boardCompensation": lookup_board_comp(b["name"], yr),
                }
                for b in blist
            ]

        laender_records[sc] = {
            "id": sc,
            "name": meta["name"],
            "type": "Bundesland",
            "stateCode": sc,
            "stateName": meta["name"],
            "population": pop,
            "hasAnyBankAllYears": True,
            "history": hist,
            "historyExclSpecial": hist_excl,
            "banksByYear": banks_by_year,
        }

    # Add verified board compensation overview list to benchmarks
    board_summary = []
    for entry in board_comp_entries:
        latest_rec = sorted(entry["records"], key=lambda r: r["year"], reverse=True)[0]
        total = int(latest_rec["boardTotalEur"])
        cnt = int(latest_rec["boardMemberCount"])
        board_summary.append(
            {
                "name": entry["canonicalName"],
                "ort": entry["ort"],
                "reportYear": int(latest_rec["year"]),
                "totalEur": total,
                "memberCount": cnt,
                "avgPerMemberEur": round(total / cnt) if cnt > 0 else None,
                "source": latest_rec["source"],
            }
        )
    board_summary.sort(key=lambda x: x["avgPerMemberEur"] or 0, reverse=True)
    benchmarks["boardCompensationSummary"] = board_summary

    dataset = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "years": years,
        "latestYear": max(years),
        "sources": {
            "bvrLists": "Bundesverband der Deutschen Volksbanken und Raiffeisenbanken (BVR) – Liste aller Genossenschaftsbanken (2018–2025)",
            "bvrBenchmarks": "BVR Ertragsentwicklung, Entwicklung seit 1970, Beschäftigte & KJA Eigenmittel (Stand 2025/2026) sowie GVB/BWGV/Genoverband",
            "geodata": "Bundesamt für Kartographie und Geodäsie (BKG) – Verwaltungsgebiete VG2500 (dl-de/by-2-0)",
            "population": "Wikidata / Destatis Kreiseinwohnerzahlen",
        },
        "kreise": kreise_records,
        "laender": laender_records,
        "nationalAverages": {
            "kreise": compute_averages(kreise_records, years, False),
            "kreiseExclSpecial": compute_averages(kreise_records, years, True),
            "laender": compute_averages(laender_records, years, False),
            "laenderExclSpecial": compute_averages(laender_records, years, True),
        },
        "benchmarks": benchmarks,
    }

    # Save outputs compactly
    (PUBLIC_DATA_DIR / "vr_dataset.json").write_text(
        json.dumps(dataset, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    (PUBLIC_DATA_DIR / "germany_kreise.json").write_text(
        json.dumps(kreise_geo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    (PUBLIC_DATA_DIR / "germany_laender.json").write_text(
        json.dumps(laender_geo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )

    latest = str(max(years))
    kreise_with_banks = sum(1 for r in kreise_records.values() if r["history"][latest]["bankCount"] > 0)
    print(f"\nExported public/data/vr_dataset.json ({(PUBLIC_DATA_DIR / 'vr_dataset.json').stat().st_size / 1024:.0f} KB)")
    print(f"Exported public/data/germany_kreise.json ({(PUBLIC_DATA_DIR / 'germany_kreise.json').stat().st_size / 1024:.0f} KB)")
    print(f"Exported public/data/germany_laender.json ({(PUBLIC_DATA_DIR / 'germany_laender.json').stat().st_size / 1024:.0f} KB)")
    print(f"Kreise with >=1 VR-Bank HQ in {latest}: {kreise_with_banks} / {len(kreise_records)}")


if __name__ == "__main__":
    main()
