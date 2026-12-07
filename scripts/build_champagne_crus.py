#!/usr/bin/env python3
"""Build Champagne Grand Cru / Premier Cru village catalog and historic polygons.

Sources (Licence Ouverte 2.0 unless noted):
- Mentions: Cahier des charges AOC Champagne, arrêté du 31 juillet 2025
  (BO Agri / INAO). The list of communes in chapter I, II b and c is the
  legal source. Downloaded WFS geometries are IGN ADMIN EXPRESS COG.
- Codes and mergers: INSEE Code officiel géographique and commune déléguée /
  associée records, cross-checked with geo.api.gouv.fr.
"""
from __future__ import annotations
import json, hashlib
from pathlib import Path
from shapely.geometry import shape, mapping
from shapely.ops import unary_union

SRC = Path("/tmp/champagne-cru-src")
# Will be passed; default later in main

DESIGNATION_SOURCE = "https://info.agriculture.gouv.fr/boagri/document_administratif-677d59b2-d392-4220-9fa3-e65dbc723244/telechargement"
INAO_PRODUCT = "https://www.inao.gouv.fr/produit/champagne-21054"
IGN_PRODUCT = "https://geoservices.ign.fr/adminexpress"
COG_SOURCE = "https://www.insee.fr/fr/information/2560452"
GEO_API_DELEGUEES = "https://geo.api.gouv.fr/communes_associees_deleguees?codeDepartement=51"

GRAND_CRU_COLOR = "#7a1631"
PREMIER_CRU_COLOR = "#e2a64f"

# Official CDC names (chapter I, II b / c), then geometry mapping.
# geometry: ("commune", insee) | ("deleguee", insee) | ("coligny",)
VILLAGES = [
    # Grand Cru — 17
    {"id":"51007","cdc_name":"Ambonnay","designation":"Grand Cru","geometry":("commune","51007"),"current_insee":"51007"},
    {"id":"51029","cdc_name":"Avize","designation":"Grand Cru","geometry":("commune","51029"),"current_insee":"51029"},
    {"id":"51030-ay","cdc_name":"Ay","designation":"Grand Cru","geometry":("deleguee","51030"),"current_insee":"51030",
     "note":"Mapped to the commune déléguée Ay, not the whole of Aÿ-Champagne (which also includes Premier Cru Bisseuil and Mareuil-sur-Ay). Official treatment of the commune nouvelle is not stated in the cahier des charges."},
    {"id":"51044","cdc_name":"Beaumont-sur-Vesle","designation":"Grand Cru","geometry":("commune","51044"),"current_insee":"51044","cdc_graphie":"Beaumont-sur Vesle"},
    {"id":"51079","cdc_name":"Bouzy","designation":"Grand Cru","geometry":("commune","51079"),"current_insee":"51079"},
    {"id":"51153","cdc_name":"Chouilly","designation":"Grand Cru","geometry":("commune","51153"),"current_insee":"51153"},
    {"id":"51196","cdc_name":"Cramant","designation":"Grand Cru","geometry":("commune","51196"),"current_insee":"51196"},
    {"id":"51331","cdc_name":"Louvois","designation":"Grand Cru","geometry":("deleguee","51331"),"current_insee":"51564",
     "note":"Mapped to the commune déléguée Louvois within Val de Livre. The cahier des charges still names Louvois, not the commune nouvelle."},
    {"id":"51338","cdc_name":"Mailly-Champagne","designation":"Grand Cru","geometry":("commune","51338"),"current_insee":"51338"},
    {"id":"51367","cdc_name":"Le Mesnil-sur-Oger","designation":"Grand Cru","geometry":("commune","51367"),"current_insee":"51367"},
    {"id":"51411","cdc_name":"Oger","designation":"Grand Cru","geometry":("deleguee","51411"),"current_insee":"51612",
     "note":"Mapped to the commune déléguée Oger within Blancs-Coteaux, which also includes Premier Cru Vertus and Voipreux and non-cru Gionges."},
    {"id":"51413","cdc_name":"Oiry","designation":"Grand Cru","geometry":("commune","51413"),"current_insee":"51413"},
    {"id":"51450","cdc_name":"Puisieulx","designation":"Grand Cru","geometry":("commune","51450"),"current_insee":"51450"},
    {"id":"51536","cdc_name":"Sillery","designation":"Grand Cru","geometry":("commune","51536"),"current_insee":"51536"},
    {"id":"51576","cdc_name":"Tours-sur-Marne","designation":"Grand Cru","geometry":("commune","51576"),"current_insee":"51576"},
    {"id":"51613","cdc_name":"Verzenay","designation":"Grand Cru","geometry":("commune","51613"),"current_insee":"51613"},
    {"id":"51614","cdc_name":"Verzy","designation":"Grand Cru","geometry":("commune","51614"),"current_insee":"51614"},
    # Premier Cru — 42
    {"id":"51028","cdc_name":"Avenay-Val-d'Or","designation":"Premier Cru","geometry":("commune","51028"),"current_insee":"51028"},
    {"id":"51049","cdc_name":"Bergères-lès-Vertus","designation":"Premier Cru","geometry":("commune","51049"),"current_insee":"51049"},
    {"id":"51058","cdc_name":"Bezannes","designation":"Premier Cru","geometry":("commune","51058"),"current_insee":"51058",
     "note":"Not in the INAO plan-inventory commune list used for cadastral parcels, but named in the cahier des charges. Shown on the cru layer only."},
    {"id":"51061","cdc_name":"Billy-le-Grand","designation":"Premier Cru","geometry":("commune","51061"),"current_insee":"51061"},
    {"id":"51064","cdc_name":"Bisseuil","designation":"Premier Cru","geometry":("deleguee","51064"),"current_insee":"51030",
     "note":"Mapped to the commune déléguée Bisseuil within Aÿ-Champagne."},
    {"id":"51112","cdc_name":"Chamery","designation":"Premier Cru","geometry":("commune","51112"),"current_insee":"51112"},
    {"id":"51119","cdc_name":"Champillon","designation":"Premier Cru","geometry":("commune","51119"),"current_insee":"51119"},
    {"id":"51152","cdc_name":"Chigny-lès-Roses","designation":"Premier Cru","geometry":("commune","51152"),"current_insee":"51152","insee_name":"Chigny-les-Roses",
     "note":"Cahier des charges graphie Chigny-lès-Roses; INSEE uses Chigny-les-Roses."},
    {"id":"51158-coligny","cdc_name":"Coligny (Val-des-Marais)","designation":"Premier Cru","geometry":("coligny",),"current_insee":"51158",
     "note":"The cahier des charges names Coligny, not the whole of Val-des-Marais. Geometry is the current Val-des-Marais commune minus the communes associées Aulnay-aux-Planches (51021), Aulnizeux (51024) and Morains (51383). No INAO opinion on the commune association was found."},
    {"id":"51172","cdc_name":"Cormontreuil","designation":"Premier Cru","geometry":("commune","51172"),"current_insee":"51172"},
    {"id":"51177","cdc_name":"Coulommes-la-Montagne","designation":"Premier Cru","geometry":("commune","51177"),"current_insee":"51177","cdc_graphie":"Coulommes-la Montagne"},
    {"id":"51200","cdc_name":"Cuis","designation":"Premier Cru","geometry":("commune","51200"),"current_insee":"51200"},
    {"id":"51202","cdc_name":"Cumières","designation":"Premier Cru","geometry":("commune","51202"),"current_insee":"51202"},
    {"id":"51210","cdc_name":"Dizy","designation":"Premier Cru","geometry":("commune","51210"),"current_insee":"51210"},
    {"id":"51225","cdc_name":"Ecueil","designation":"Premier Cru","geometry":("commune","51225"),"current_insee":"51225","insee_name":"Écueil",
     "note":"Cahier des charges graphie Ecueil; INSEE uses Écueil."},
    {"id":"51239","cdc_name":"Etrechy","designation":"Premier Cru","geometry":("commune","51239"),"current_insee":"51239","insee_name":"Étréchy",
     "note":"Cahier des charges graphie Etrechy; INSEE uses Étréchy."},
    {"id":"51281","cdc_name":"Grauves","designation":"Premier Cru","geometry":("commune","51281"),"current_insee":"51281"},
    {"id":"51287","cdc_name":"Hautvillers","designation":"Premier Cru","geometry":("commune","51287"),"current_insee":"51287"},
    {"id":"51310","cdc_name":"Jouy-lès-Reims","designation":"Premier Cru","geometry":("commune","51310"),"current_insee":"51310"},
    {"id":"51333","cdc_name":"Ludes","designation":"Premier Cru","geometry":("commune","51333"),"current_insee":"51333"},
    {"id":"51347","cdc_name":"Mareuil-sur-Ay","designation":"Premier Cru","geometry":("deleguee","51347"),"current_insee":"51030",
     "note":"Mapped to the commune déléguée Mareuil-sur-Ay within Aÿ-Champagne."},
    {"id":"51365","cdc_name":"Les Mesneux","designation":"Premier Cru","geometry":("commune","51365"),"current_insee":"51365"},
    {"id":"51375","cdc_name":"Montbré","designation":"Premier Cru","geometry":("commune","51375"),"current_insee":"51375"},
    {"id":"51392","cdc_name":"Mutigny","designation":"Premier Cru","geometry":("commune","51392"),"current_insee":"51392"},
    {"id":"51422","cdc_name":"Pargny-lès-Reims","designation":"Premier Cru","geometry":("commune","51422"),"current_insee":"51422"},
    {"id":"51431","cdc_name":"Pierry","designation":"Premier Cru","geometry":("commune","51431"),"current_insee":"51431"},
    {"id":"51461","cdc_name":"Rilly-la-Montagne","designation":"Premier Cru","geometry":("commune","51461"),"current_insee":"51461"},
    {"id":"51471","cdc_name":"Sacy","designation":"Premier Cru","geometry":("commune","51471"),"current_insee":"51471"},
    {"id":"51532","cdc_name":"Sermiers","designation":"Premier Cru","geometry":("commune","51532"),"current_insee":"51532"},
    {"id":"51562","cdc_name":"Taissy","designation":"Premier Cru","geometry":("commune","51562"),"current_insee":"51562"},
    {"id":"51564-tauxieres","cdc_name":"Tauxières","designation":"Premier Cru","geometry":("deleguee","51564"),"current_insee":"51564",
     "note":"Mapped to the commune déléguée Tauxières-Mutry, the chef-lieu of Val de Livre. The cahier des charges writes Tauxières; no separate historic Mutry polygon was found, so the whole déléguée is used and labelled conservatively."},
    {"id":"51580","cdc_name":"Trépail","designation":"Premier Cru","geometry":("commune","51580"),"current_insee":"51580"},
    {"id":"51584","cdc_name":"Trois-Puits","designation":"Premier Cru","geometry":("commune","51584"),"current_insee":"51584"},
    {"id":"51599","cdc_name":"Vaudemanges","designation":"Premier Cru","geometry":("commune","51599"),"current_insee":"51599","insee_name":"Vaudemange",
     "note":"Cahier des charges graphie Vaudemanges; current INSEE name is Vaudemange. Unique match, so the current commune is used."},
    {"id":"51612-vertus","cdc_name":"Vertus","designation":"Premier Cru","geometry":("deleguee","51612"),"current_insee":"51612",
     "note":"Mapped to the commune déléguée Vertus within Blancs-Coteaux, not the whole commune nouvelle."},
    {"id":"51622","cdc_name":"Villedommange","designation":"Premier Cru","geometry":("commune","51622"),"current_insee":"51622","insee_name":"Ville-Dommange",
     "note":"Cahier des charges graphie Villedommange; INSEE uses Ville-Dommange."},
    {"id":"51627","cdc_name":"Villeneuve-Renneville","designation":"Premier Cru","geometry":("commune","51627"),"current_insee":"51627","insee_name":"Villeneuve-Renneville-Chevigny",
     "note":"Cahier des charges writes Villeneuve-Renneville; the current INSEE commune is Villeneuve-Renneville-Chevigny, a single unit already in the official geographic code before 1943. No commune déléguée/associée split remains. The current commune is used, with the name difference noted. This is not a recent mixed Grand/Premier Cru merger."},
    {"id":"51629","cdc_name":"Villers-Allerand","designation":"Premier Cru","geometry":("commune","51629"),"current_insee":"51629"},
    {"id":"51631","cdc_name":"Villers-aux-Nœuds","designation":"Premier Cru","geometry":("commune","51631"),"current_insee":"51631"},
    {"id":"51636","cdc_name":"Villers-Marmery","designation":"Premier Cru","geometry":("commune","51636"),"current_insee":"51636"},
    {"id":"51651","cdc_name":"Voipreux","designation":"Premier Cru","geometry":("deleguee","51651"),"current_insee":"51612",
     "note":"Mapped to the commune déléguée Voipreux within Blancs-Coteaux."},
    {"id":"51657","cdc_name":"Vrigny","designation":"Premier Cru","geometry":("commune","51657"),"current_insee":"51657"},
]

def index_fc(path):
    data = json.loads(path.read_text())
    out = {}
    for f in data["features"]:
        out[f["properties"]["code_insee"]] = f
    return out

def main():
    communes = index_fc(SRC / "ign-communes-needed.json")
    # merged current also has 51030, 51612, 51564 (not used as cru geometry)
    merged = index_fc(SRC / "ign-merged-current.json")
    deleg = index_fc(SRC / "ign-deleguees-needed.json")

    # Coligny = Val-des-Marais minus three associated communes
    parent = shape(communes["51158"]["geometry"])
    assoc = unary_union([shape(deleg[c]["geometry"]) for c in ("51021","51024","51383")])
    coligny = parent.difference(assoc)
    if coligny.is_empty or not coligny.is_valid:
        raise SystemExit(f"Coligny difference invalid/empty: valid={coligny.is_valid} empty={coligny.is_empty}")
    # area in deg^2 is fine for ratios; also compare cadastral ha if needed
    checks = {
        "val_des_marais_area": parent.area,
        "associated_area": assoc.area,
        "coligny_area": coligny.area,
        "coligny_share": coligny.area / parent.area,
        "ay_deleg_vs_current": shape(deleg["51030"]["geometry"]).area / shape(merged["51030"]["geometry"]).area,
        "vertus_deleg_vs_current": shape(deleg["51612"]["geometry"]).area / shape(merged["51612"]["geometry"]).area,
        "tauxieres_deleg_vs_current": shape(deleg["51564"]["geometry"]).area / shape(merged["51564"]["geometry"]).area,
        "louvois_share_of_val_de_livre": shape(deleg["51331"]["geometry"]).area / shape(merged["51564"]["geometry"]).area,
    }
    if checks["coligny_share"] < 0.2 or checks["coligny_share"] > 0.95:
        raise SystemExit(f"unexpected Coligny share {checks['coligny_share']}")
    if checks["ay_deleg_vs_current"] > 0.7:
        raise SystemExit(f"Ay déléguée looks too large vs Aÿ-Champagne: {checks['ay_deleg_vs_current']}")

    features = []
    catalog = []
    for row in VILLAGES:
        kind = row["geometry"][0]
        if kind == "commune":
            insee = row["geometry"][1]
            feat = communes[insee]
            geom = feat["geometry"]
            insee_name = feat["properties"]["nom_officiel"]
        elif kind == "deleguee":
            insee = row["geometry"][1]
            feat = deleg[insee]
            geom = feat["geometry"]
            insee_name = feat["properties"]["nom_officiel"]
        else:
            insee = "51158"
            geom = mapping(coligny)
            insee_name = "Coligny"
        color = GRAND_CRU_COLOR if row["designation"]=="Grand Cru" else PREMIER_CRU_COLOR
        props = {
            "id": row["id"],
            "name": row["cdc_name"],
            "label": row["cdc_name"],
            "designation": row["designation"],
            "insee": insee,
            "current_insee": row["current_insee"],
            "insee_name": row.get("insee_name") or insee_name,
            "color": color,
        }
        if row.get("note"):
            props["note"] = row["note"]
        features.append({"type":"Feature","geometry":geom,"properties":props})
        g = shape(geom)
        minx, miny, maxx, maxy = g.bounds
        entry = {k: row[k] for k in ("id","cdc_name","designation","current_insee") if k in row}
        entry["insee"] = insee
        entry["insee_name"] = row.get("insee_name") or insee_name
        entry["geometry_kind"] = kind
        entry["bbox"] = [round(minx,6), round(miny,6), round(maxx,6), round(maxy,6)]
        if row.get("cdc_graphie"):
            entry["cdc_graphie"] = row["cdc_graphie"]
        if row.get("note"):
            entry["note"] = row["note"]
        catalog.append(entry)

    gc = [v for v in catalog if v["designation"]=="Grand Cru"]
    pc = [v for v in catalog if v["designation"]=="Premier Cru"]
    assert len(catalog)==59 and len(gc)==17 and len(pc)==42, (len(catalog), len(gc), len(pc))
    ids = [v["id"] for v in catalog]
    assert len(ids)==len(set(ids))

    catalog_doc = {
        "source": DESIGNATION_SOURCE,
        "sources": {
            "designation": DESIGNATION_SOURCE,
            "inao_product": INAO_PRODUCT,
            "geometry": IGN_PRODUCT,
            "geometry_license": "Licence Ouverte 2.0",
            "geometry_product": "IGN ADMIN EXPRESS COG (WFS ADMINEXPRESS-COG.LATEST)",
            "codes": COG_SOURCE,
            "delegated_communes": GEO_API_DELEGUEES,
        },
        "accessed": "2026-12-07",
        "note": "Mentions follow the cahier des charges list of historic commune names. Geometries use current IGN commune polygons where the named commune is still a simple commune, and IGN commune déléguée/associée polygons where the list names a pre-merger village. Coligny is the residual of Val-des-Marais after subtracting its communes associées. Designations are village mentions, not parcel or wine qualifications. Merged current communes are not given a single designation.",
        "colors": {"Grand Cru": GRAND_CRU_COLOR, "Premier Cru": PREMIER_CRU_COLOR},
        "villages": catalog,
        "counts": {"grand_cru": 17, "premier_cru": 42, "total": 59},
        "area_checks": checks,
    }
    geo = {
        "type": "FeatureCollection",
        "name": "champagne-crus",
        "attribution": "IGN ADMIN EXPRESS COG · Licence Ouverte 2.0",
        "features": features,
    }
    return catalog_doc, geo, checks

if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--src", type=Path, default=SRC, help="Directory of IGN WFS snapshots")
    p.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[1])
    args = p.parse_args()
    SRC = args.src  # noqa: used by main via global
    globals()["SRC"] = args.src
    catalog_doc, geo, checks = main()
    catalog_path = args.repo / "content" / "champagne-crus.json"
    geo_path = args.repo / "web" / "public" / "data" / "champagne-crus.geojson"
    catalog_path.write_text(json.dumps({k:v for k,v in catalog_doc.items() if k!="area_checks"}, ensure_ascii=False, indent=1)+"\n", encoding="utf-8")
    geo_path.write_text(json.dumps(geo, ensure_ascii=False, separators=(",",":")), encoding="utf-8")
    print("wrote", catalog_path, geo_path)
    print("checks", json.dumps(checks, indent=2))
    print("villages", len(catalog_doc["villages"]), "gc", catalog_doc["counts"]["grand_cru"], "pc", catalog_doc["counts"]["premier_cru"])
