import entities from './entityGuides.json';

export const GUIDE_LANGUAGES = ['ko', 'en', 'ja'] as const;
export type GuideLanguage = typeof GUIDE_LANGUAGES[number];
export const REGION_GUIDES = [
  {slug:'burgundy', reviewed:'2026-12-13', label:'부르고뉴 와인 지도', region:'burgundy', sources:[
    {name:'BIVB · Appellation classification', url:'https://www.vins-bourgogne.fr/plan-de-site/classification-des-appellations,2314,12208.html'},
    {name:'BIVB · Decoding the AOCs', url:'https://www.bourgogne-wines.com/wine-and-terroir/decoding-the-aocs/bourgogne-wines-decoding-the-aocs,2467,9263.html'},
    {name:'BIVB · Locating the Bourgogne region', url:'https://www.bourgogne-wines.com/wine-and-terroir/locating-the-bourgogne-region/locating-the-bourgogne-region%2C3202%2C14763.html'},
    {name:'BIVB · Chablis and the Grand Auxerrois', url:'https://www.bourgogne-wines.com/wine-and-terroir/our-vineyards/chablis-and-the-grand-auxerrois/chablis-and-grand-auxerrois-the-green-gold-of-the-bourgogne-region,2469,9312.html'},
    {name:'BIVB · Côte de Nuits and Hautes Côtes de Nuits', url:'https://www.bourgogne-wines.com/wine-and-terroir/our-vineyards/cote-de-nuits-and-hautes-cotes-de-nuits/cote-de-nuits-and-hautes-cotes-de-nuits-purple-and-gold,2470,9313.html'},
    {name:'BIVB · Côte de Beaune and Hautes Côtes de Beaune', url:'https://www.bourgogne-wines.com/wine-and-terroir/our-vineyards/cote-de-beaune-and-hautes-cotes-de-beaune/cote-de-beaune-and-the-hautes-cotes-de-beaune-a-winegrowing-region-renowned-for-its-legendary-wines,2471,9314.html'},
    {name:'BIVB · Côte Chalonnaise and Couchois', url:'https://www.bourgogne-wines.com/wine-and-terroir/our-vineyards/the-cote-chalonnaise-and-couchois/the-cote-chalonnaise-and-the-couchois-historical-winegrowing-terroir,2472,9316.html'},
    {name:'BIVB · The Mâconnais', url:'https://www.bourgogne-wines.com/wine-and-terroir/our-vineyards/the-maconnais/the-maconnais-the-southernmost-entry-point-to-the-bourgogne-region,2473,9317.html'},
    {name:'BIVB · Key figures 2026', url:'https://www.bourgogne-wines.com/our-resources/gallery_files/site/72878/72882.pdf'},
    {name:'BIVB · Discovering Bourgogne wines', url:'https://www.bourgogne-wines.com/gallery_files/site/289/290/83968.pdf'},
    {name:'UNESCO · The Climats, terroirs of Burgundy', url:'https://whc.unesco.org/en/list/1425/'},
    {name:'INAO · Vineyard parcel boundaries', url:'https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/'},
    {name:'BIVB · FAQ: the 33 Grand Cru appellations', url:'https://www.vins-bourgogne.fr/faq/faq,2529,9409.html?args=Y29tcF9pZD0xNTQ3JmFjdGlvbj12aWV3X3FyJmlkPTcmZmFxX2NhdD03fA%3D%3D'},
    {name:'BIVB · Corton-Charlemagne (Charlemagne not in use)', url:'https://www.bourgogne-wines.com/wine-and-terroir/bourgogne-and-its-appellations/gallery_files/site/321/402/79294/79362.pdf'},
  ]},
  {slug:'barolo', reviewed:'2026-12-13', label:'바롤로 와인 지도', region:'barolo', sources:[
    {name:'Consorzio · Barolo DOCG', url:'https://www.langhevini.it/en/le-denominazioni-tutelate-dal-consorzio/barolo-docg/'},
    {name:'Regione Piemonte · DOC/DOCG production zones', url:'https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67'},
    {name:'MASAF · Barolo DOCG production rules', url:'https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/24322'},
    {name:'Enoteca Regionale del Barolo · The wine Barolo', url:'https://www.enotecadelbarolo.it/the-wine-barolo/?lang=en'},
    {name:'Enoteca Regionale del Barolo · The Barolo area', url:'https://www.enotecadelbarolo.it/the-wine-barolo/the-barolo-area/?lang=en'},
    {name:'Enoteca Regionale del Barolo · Barolo MGA', url:'https://www.enotecadelbarolo.it/the-wine-barolo/barolo-mga/?lang=en'},
  ]},
  {slug:'napa-valley', reviewed:'2026-12-06', label:'나파 밸리 와인 지도', region:'napa', sources:[
    {name:'Opus One · Official address', url:'https://www.opusonewinery.com/contact/'},
    {name:'Aubert · Official address', url:'https://www.aubertwines.com/contact/'},
    {name:'Far Niente · Official address', url:'https://farniente.com/contact-us'},
    {name:'TTB · AVA Map Explorer', url:'https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer'},
    {name:'TTB · Wine labeling: appellation of origin (27 CFR 4.25)', url:'https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/labeling-wine/wine-labeling-appellation-of-origin'},
    {name:'eCFR · 27 CFR 9.23 Napa Valley', url:'https://www.ecfr.gov/current/title-27/chapter-I/subchapter-A/part-9/section-9.23'},
    {name:'Napa Valley Vintners · Nested AVAs', url:'https://wine.napavintners.com/articles/the-evolution-of-napa-valley-s-nested-avas--291'},
    {name:'Napa Valley Vintners · Appellations', url:'https://napavintners.com/napa_valley/appellations/'},
    {name:'Napa Valley Vintners · Fast facts', url:'https://napavintners.com/press/docs/napa_valley_fast_facts.pdf'},
    {name:'Visit Napa Valley · Wine tasting tips', url:'https://www.visitnapavalley.com/wineries/wine-tasting-tips/'},
    {name:'Smithsonian · 1973 Stag\'s Leap Wine Cellars Cabernet Sauvignon', url:'https://americanhistory.si.edu/collections/object/nmah_1297104'},
    {name:'Smithsonian · 1973 Chateau Montelena Chardonnay', url:'https://americanhistory.si.edu/collections/object/nmah_1297105'},
  ]},
  // #12: map regions with enough mapped data for a standalone guide.
  {slug:'bordeaux', reviewed:'2026-12-13', label:'보르도 와인 지도', region:'bordeaux', sources:[
    {name:'Bordeaux Wine Council · Classifications', url:'https://www.bordeaux.com/en/classifications/'},
    {name:'Bordeaux Wine Council · Appellations', url:'https://www.bordeaux.com/en/designations/'},
    {name:'Bordeaux Wine Council · 1855 classification', url:'https://bordeaux.com/us/Our-Terroir/Classifications/Grand-Cru-Classes-en-1855'},
    {name:'INAO · Saint-Émilion grand cru classification (2022)', url:'https://www.inao.gouv.fr/lettres-odg/septembre-2022/saint-emilion-grand-cru-classement'},
    {name:'Bordeaux Wine Council · Grape varieties', url:'https://www.bordeaux.com/en/grape-varieties/'},
    {name:'Bordeaux Wine Council · Médoc', url:'https://www.bordeaux.com/en/designations/medoc/'},
    {name:'Bordeaux Wine Council · Pauillac', url:'https://www.bordeaux.com/en/designations/medoc/pauillac/'},
    {name:'Bordeaux Wine Council · Margaux', url:'https://www.bordeaux.com/en/designations/medoc/margaux/'},
    {name:'Bordeaux Wine Council · Saint-Julien', url:'https://www.bordeaux.com/en/designations/medoc/saint-julien/'},
    {name:'Bordeaux Wine Council · Saint-Estèphe', url:'https://www.bordeaux.com/en/designations/medoc/saint-estephe/'},
    {name:'Bordeaux Wine Council · Pessac-Léognan', url:'https://www.bordeaux.com/en/designations/graves-sauternes/pessac-leognan/'},
    {name:'Bordeaux Wine Council · Sauternes', url:'https://www.bordeaux.com/en/designations/graves-sauternes/sauternes/'},
    {name:'Bordeaux Wine Council · Saint-Émilion', url:'https://www.bordeaux.com/en/designations/saint-emilion-pomerol-fronsac/saint-emilion/'},
    {name:'Bordeaux Wine Council · Pomerol', url:'https://www.bordeaux.com/en/designations/saint-emilion-pomerol-fronsac/pomerol/'},
    {name:'UNESCO · Jurisdiction of Saint-Emilion', url:'https://whc.unesco.org/en/list/932/'},
    {name:'DRAAF Nouvelle-Aquitaine · Gironde wine sector key figures (June 2026)', url:'https://draaf.nouvelle-aquitaine.agriculture.gouv.fr/IMG/pdf/essentiel_no80_-_la_filiere_viticole_girondine___chiffres_cles.pdf'},
    {name:'INAO · Vineyard parcel boundaries', url:'https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/'},
    {name:'Bordeaux Wine Council (CIVB) · L’essentiel des vins de Bordeaux 2025: 65 AOC', url:'https://www.hotellerie-restauration.ac-versailles.fr/IMG/pdf/l_essentiel_des_vins_de_bdx_2025.pdf'},
  ]},
  {slug:'champagne', reviewed:'2026-12-08', label:'샹파뉴 와인 지도', region:'champagne', sources:[
    {name:'Comité Champagne · The Champagne region', url:'https://www.champagne.fr/en/about-champagne/a-great-blended-wine/the-champagne-region'},
    {name:'Comité Champagne · Champagne at a glance (2025 key figures)', url:'https://www.champagne.fr/en/find-out-more/champagne-at-a-glance'},
    {name:'Comité Champagne · Soil', url:'https://www.champagne.fr/en/about-champagne/the-champagne-terroir/champagne-and-its-soil'},
    {name:'Comité Champagne · FAQ', url:'https://www.champagne.fr/en/champagne-frequently-asked-questions'},
    {name:'Comité Champagne · Dosage', url:'https://www.champagne.fr/en/about-champagne/how-champagne-is-made/dosage'},
    {name:'AOC Champagne · Cahier des charges (2025)', url:'https://www.champagne.fr/system/files/2026-11/CDC_Champagne_070825.pdf'},
    {name:'UNESCO · Champagne Hillsides, Houses and Cellars', url:'https://whc.unesco.org/en/list/1465/'},
    {name:'Etalab · Cadastre (PCI)', url:'https://cadastre.data.gouv.fr/'},
    {name:'AOC Champagne · Cahier des charges (BO Agri, 31 July 2025)', url:'https://info.agriculture.gouv.fr/boagri/document_administratif-677d59b2-d392-4220-9fa3-e65dbc723244/telechargement'},
    {name:'IGN · ADMIN EXPRESS', url:'https://geoservices.ign.fr/adminexpress'},
  ]},
  {slug:'rhone', reviewed:'2026-12-09', label:'론 와인 지도', region:'rhone', sources:[
    {name:'Inter Rhône · Côtes du Rhône Villages', url:'https://www.vins-rhone.com/en/aoc-cotes-du-rhone-villages'},
    {name:'Inter Rhône · Key figures 2025', url:'https://www.vins-rhone.com/sites/vignoble/files/documentation/2026-05/INTER-RHONE-CHIFFRES-CLES-2025-EN.pdf'},
    {name:'Inter Rhône · Côtes du Rhône AOC', url:'https://www.vins-rhone.com/en/aoc-cotes-du-rhone'},
    {name:'Inter Rhône · Côte-Rôtie', url:'https://www.vins-rhone.com/en/cotes-du-rhone-cru-aoc-cote-rotie'},
    {name:'Inter Rhône · Hermitage', url:'https://www.vins-rhone.com/en/cotes-du-rhone-cru-aoc-hermitage'},
    {name:'Inter Rhône · Condrieu', url:'https://www.vins-rhone.com/en/cotes-du-rhone-cru-aoc-condrieu'},
    {name:'Inter Rhône · Saint-Joseph', url:'https://www.vins-rhone.com/en/cotes-du-rhone-cru-aoc-saint-joseph'},
    {name:'Inter Rhône · Cornas', url:'https://www.vins-rhone.com/en/cotes-du-rhone-cru-aoc-cornas'},
    {name:'Inter Rhône · Crozes-Hermitage', url:'https://www.vins-rhone.com/en/cotes-du-rhone-cru-aoc-crozes-hermitage'},
    {name:'Inter Rhône · Saint-Péray', url:'https://www.vins-rhone.com/en/cotes-du-rhone-cru-aoc-saint-peray'},
    {name:'Inter Rhône · Châteauneuf-du-Pape', url:'https://www.vins-rhone.com/en/cotes-du-rhone-cru-aoc-chateauneuf-du-pape'},
    {name:'Châteauneuf-du-Pape growers\' syndicate · Key figures', url:'https://en.chateauneuf.com/key-figures-apellation/'},
    {name:'Châteauneuf-du-Pape growers\' syndicate · Thirteen grape varieties', url:'https://en.chateauneuf.com/appellation-chateauneuf-du-pape/13-grapes-chateauneuf-du-pape/'},
    {name:'Commune of Châteauneuf-du-Pape · History of the village', url:'https://www.chateauneufdupape.org/fr/48/histoire-du-village-de-chateauneuf-du-pape'},
    {name:'Wine-Searcher · Rhône Valley', url:'https://www.wine-searcher.com/regions-rhone'},
    {name:'INAO · Vineyard parcel boundaries', url:'https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/'},
  ]},
  {slug:'sonoma', reviewed:'2026-11-30', label:'소노마 와인 지도', region:'sonoma', sources:[
    {name:'TTB · AVA Map Explorer', url:'https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer'},
    {name:'eCFR · 27 CFR Part 9 Subpart C', url:'https://www.ecfr.gov/current/title-27/chapter-I/subchapter-A/part-9/subpart-C'},
  ]},
  {slug:'willamette-valley', reviewed:'2026-11-30', label:'윌래밋 밸리 와인 지도', region:'willamette', sources:[
    {name:'TTB · AVA Map Explorer', url:'https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer'},
    {name:'eCFR · 27 CFR 9.90 Willamette Valley', url:'https://www.ecfr.gov/current/title-27/section-9.90'},
  ]},
  {slug:'paso-robles', reviewed:'2026-12-22', label:'파소 로블스 와인 지도', region:'paso-robles', sources:[
    {name:'eCFR · 27 CFR 9.84 Paso Robles', url:'https://www.ecfr.gov/current/title-27/section-9.84'},
    {name:"Paso Robles Wine Country Alliance · Geography & Climate", url:"https://pasowine.com/paso-robles/geography-climate/"},
    {name:"Federal Register · 11 AVAs within Paso Robles (2014)", url:"https://govinfo.gov/content/pkg/FR-2014-10-09/pdf/2014-24169.pdf"},
    {name:'UC Davis Library · American Viticultural Areas Project (CC0)', url:'https://github.com/UCDavisLibrary/ava'},
  ]},
  {slug:'santa-barbara', reviewed:'2026-12-22', label:'샌타바버라 와인 지도', region:'santa-barbara', sources:[
    {name:"Santa Barbara Vintners · Wine growing areas", url:"https://sbcountywines.com/areas-avas/"},
    {name:"Santa Barbara Vintners · Sta. Rita Hills", url:"https://www.sbcountywines.com/sta-rita-hills/"},
    {name:'eCFR · 27 CFR 9.54 Santa Ynez Valley', url:'https://www.ecfr.gov/current/title-27/section-9.54'},
    {name:'eCFR · 27 CFR 9.28 Santa Maria Valley', url:'https://www.ecfr.gov/current/title-27/section-9.28'},
    {name:'UC Davis Library · American Viticultural Areas Project (CC0)', url:'https://github.com/UCDavisLibrary/ava'},
  ]},
  {slug:'walla-walla-valley', reviewed:'2026-12-22', label:'왈라왈라 밸리 와인 지도', region:'walla-walla', sources:[
    {name:"Washington State Wine Commission · Walla Walla Valley AVA profile", url:"https://www.washingtonwine.org/wp-content/uploads/2021/01/AVA-Profiles_Walla-Walla-Valley.pdf"},
    {name:"Oregon Wine Board · Walla Walla Valley", url:"https://trade.oregonwine.org/?p=27341"},
    {name:'eCFR · 27 CFR 9.91 Walla Walla Valley', url:'https://www.ecfr.gov/current/title-27/section-9.91'},
    {name:'eCFR · 27 CFR 9.249 The Rocks District of Milton-Freewater', url:'https://www.ecfr.gov/current/title-27/section-9.249'},
    {name:'UC Davis Library · American Viticultural Areas Project (CC0)', url:'https://github.com/UCDavisLibrary/ava'},
  ]},
  {slug:'finger-lakes', reviewed:'2026-12-22', label:'핑거 레이크스 와인 지도', region:'finger-lakes', sources:[
    {name:"Finger Lakes Wine Alliance · Quick facts", url:"https://fingerlakeswinealliance.com/quick-facts/"},
    {name:"New York Wine & Grape Foundation · Finger Lakes", url:"https://newyorkwines.org/avas/finger-lakes/"},
    {name:'eCFR · 27 CFR 9.34 Finger Lakes', url:'https://www.ecfr.gov/current/title-27/section-9.34'},
    {name:'UC Davis Library · American Viticultural Areas Project (CC0)', url:'https://github.com/UCDavisLibrary/ava'},
  ]},
  {slug:'us-ava-map', reviewed:'2026-12-22', label:'미국 AVA 와인 지도', region:'us-ava', sources:[
    {name:"TTB · List of AVAs", url:"https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/list-of-avas"},
    {name:"27 CFR 4.25 · Appellations of origin", url:"https://www.law.cornell.edu/cfr/text/27/4.25"},
    {name:'eCFR · 27 CFR Part 9 Subpart C', url:'https://www.ecfr.gov/current/title-27/chapter-I/subchapter-A/part-9/subpart-C'},
    {name:'UC Davis Library · American Viticultural Areas Project (CC0)', url:'https://github.com/UCDavisLibrary/ava'},
  ]},
  {slug:'alsace', reviewed:'2026-12-22', label:'알자스 와인 지도', region:'alsace', sources:[
    {name:"CIVA · Grands Crus d’Alsace", url:"https://www.vinsalsace.com/fr/grands-crus/"},
    {name:"Alsace grand cru · Joint specification (BO Agri, amended 9 May 2022)", url:"https://info.agriculture.gouv.fr/boagri/document_administratif-4cec3ff9-abd4-4253-a1db-245ddd809faa/telechargement"},
    {name:"Décret n° 2011-1373 · 51 Alsace grand cru AOCs (Légifrance)", url:"https://www.legifrance.gouv.fr/loda/id/JORFTEXT000024720611"},
    {name:"Arrêté du 9 mai 2022 · red Alsace grand cru (Légifrance)", url:"https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000045792474"},
    {name:"CIVA · AOC Alsace", url:"https://www.vinsalsace.com/fr/gouts-et-couleurs/aoc/aoc-alsace/"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
    {name:"CIVA · AOC Alsace Grand Cru", url:"https://www.vinsalsace.com/fr/gouts-et-couleurs/aoc/aoc-alsace-grands-crus/"},
    {name:"INAO · Alsace Grand Cru", url:"https://www.inao.gouv.fr/node/50"},
    {name:"CIVA · Press kit: the vineyard", url:"https://www.vinsalsace.com/assets/files/presse/dossier_presse_fr.pdf"},
    {name:"CIVA · Terroir and climate", url:"https://www.vinsalsace.com/fr/terroirs/genie-du-terroir/"},
    {name:"CIVA · Geology of the Alsace terroirs", url:"https://www.vinsalsace.com/fr/terroirs/geologie-remarquable/"},
  ]},
  {slug:'beaujolais', reviewed:'2026-12-08', label:'보졸레 와인 지도', region:'beaujolais', sources:[
    {name:"Inter Beaujolais · The 12 appellations", url:"https://www.beaujolais.com/decouvrir/nos-12-appellations/"},
    {name:"Inter Beaujolais · Chiroubles (altitude)", url:"https://www.beaujolais.com/appellation/chiroubles/"},
    {name:"Inter Beaujolais · Moulin-à-Vent", url:"https://www.beaujolais.com/appellation/moulin-a-vent/"},
    {name:"Inter Beaujolais · Régnié", url:"https://www.beaujolais.com/appellation/regnie/"},
    {name:"Brouilly · Specification (BO Agri, 20 February 2024)", url:"https://info.agriculture.gouv.fr/boagri/document_administratif-2617e4f4-e428-45e2-b2e6-4f98c00ff528/telechargement"},
    {name:"Beaujolais · 2026 approved specification (Journal officiel)", url:"https://info.agriculture.gouv.fr/boagri/document_administratif-587d5ea5-ef21-44d1-ad87-80a5851ec807/telechargement"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
    {name:"Inter Beaujolais · Beaujolais handbook", url:"https://carnet.beaujolais.com/en/"},
    {name:"Inter Beaujolais · Press kit 2025", url:"https://www.beaujolais.com/wp-content/uploads/sites/2/2025/09/Dossier-de-presse-Beaujolais-Nouveaux_2025.pdf"},
  ]},
  {slug:'loire-valley', reviewed:'2026-12-04', label:'루아르 와인 지도', region:'loire', sources:[
    {name:"BIVC · Centre-Loire wines", url:"https://www.vins-centre-loire.com/fr/qui-sommes-nous/"},
    {name:"InterLoire · Loire wine appellations guide", url:"https://www.vinsdeloire.fr/sites/interloire/files/2025-11/guide-appellations-2024-bd_compressed.pdf"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
  ]},
  {slug:'jura', reviewed:'2026-12-04', label:'쥐라 와인 지도', region:'jura', sources:[
    {name:"CIVJ · Jura appellations map", url:"https://www.jura-vins.com/medias/nos-vins/1-appellations/1-carte-appellations/VDJ-Carte-aoc.pdf"},
    {name:"Château-Chalon · 2026 approved specification (Journal officiel)", url:"https://info.agriculture.gouv.fr/boagri/document_administratif-80d3d5a7-3798-4166-b191-9373c5690bbb/telechargement"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
  ]},
  {slug:'languedoc', reviewed:'2026-12-04', label:'랑그도크 와인 지도', region:'languedoc', sources:[
    {name:"CIVL · Languedoc wines", url:"https://languedoc-wines.com/"},
    {name:"Languedoc · approved specification (Journal officiel)", url:"https://info.agriculture.gouv.fr/boagri/document_administratif-ec0fa131-4766-401d-9f09-aa0f942d6504"},
    {name:"Légifrance · Montpeyroux approval, August 2026", url:"https://www.legifrance.gouv.fr/loda/id/JORFTEXT000054683406"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
  ]},
  {slug:'roussillon', reviewed:'2026-12-04', label:'루시용 와인 지도', region:'roussillon', sources:[
    {name:"CIVR · Roussillon AOC and IGP", url:"https://www.roussillon.wine/vins-et-terroirs/nos-aoc-et-igp/"},
    {name:"INAO · Maury", url:"https://www.inao.gouv.fr/en/node/2589"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
  ]},
  {slug:'provence', reviewed:'2026-12-04', label:'프로방스 와인 지도', region:'provence', sources:[
    {name:"CIVP · Provence appellations map", url:"https://www.vinsdeprovence.com/les-appellations/carte-des-appellations"},
    {name:"Côtes de Provence · approved specification (Journal officiel)", url:"https://info.agriculture.gouv.fr/boagri/document_administratif-87705d16-5cc6-4a06-b9a6-0d72813a3371/telechargement"},
    {name:"Légifrance · Bandol, 2026 approval", url:"https://www.legifrance.gouv.fr/loda/id/JORFTEXT000054683427"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
  ]},
  {slug:'southwest-france', reviewed:'2026-12-04', label:'프랑스 남서부 와인 지도', region:'sud-ouest', sources:[
    {name:"IVSO · South West wine regions map", url:"https://www.vignobles-sudouest.fr/carte-interactive/"},
    {name:"INAO · Pacherenc du Vic-Bilh", url:"https://www.inao.gouv.fr/node/9138"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
  ]},
  {slug:'savoie', reviewed:'2026-12-04', label:'사부아 와인 지도', region:'savoie', sources:[
    {name:"CIVS · Savoie geographical designations", url:"https://vindesavoie.fr/en/geographical-designations"},
    {name:"INAO · Roussette de Savoie Monthoux", url:"https://www.inao.gouv.fr/produit/roussette-de-savoie-monthoux-16757"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
  ]},
  {slug:'corsica', reviewed:'2026-12-04', label:'코르시카 와인 지도', region:'corse', sources:[
    {name:"CIV Corse · AOP, IGP and VSIG", url:"https://www.vinsdecorse.com/en/naturally-singular/aop-igp-and-vsig"},
    {name:"INAO · Vin de Corse specification", url:"https://inao.gouv.fr/produit/vin-de-corse-ou-corse-figari-blanc-16064"},
    {name:"INAO · Vineyard parcel boundaries", url:"https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"},
  ]},
  {slug:'barbaresco', reviewed:'2026-12-04', label:'바르바레스코 와인 지도', region:'barbaresco', sources:[
    {name:"Consorzio · Barbaresco DOCG", url:"https://www.langhevini.it/wp-content/uploads/2019/05/DOCG-Barbaresco-.pdf"},
    {name:"Regione Piemonte · DOC/DOCG production zones", url:"https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67"},
  ]},
  {slug:'chianti-classico', reviewed:'2026-12-04', label:'키안티 클라시코 와인 지도', region:'chianti-classico', sources:[
    {name:"MASAF · Chianti Classico", url:"https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/20089"},
    {name:"Consorzio Vino Chianti Classico · UGA", url:"https://www.chianticlassico.com/territorio/uga/"},
    {name:"Regione Toscana · Wine production zones", url:"https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip"},
  ]},
  {slug:'barossa', reviewed:'2026-12-19', label:'바로사 와인 지도', region:'barossa', sources:[
    {name:'Wine Australia · Barossa', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/barossa-geographical-indication'},
    {name:'Wine Australia · Barossa Valley', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/barossa-valley-geographical-indication'},
    {name:'Wine Australia · Eden Valley', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/eden-valley-geographical-indication'},
    {name:'Wine Australia · High Eden', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/high-eden-geographical-indication'},
  ]},
  {slug:'adelaide-hills', reviewed:'2026-12-19', label:'애들레이드 힐스 와인 지도', region:'adelaide-hills', sources:[
    {name:'Wine Australia · Adelaide Hills', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/adelaide-hills-geographical-indication'},
    {name:'Wine Australia · Lenswood', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/lenswood-geographical-indication'},
    {name:'Wine Australia · Piccadilly Valley', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/piccadilly-valley-geographical-indication'},
    {name:'Geological Survey of South Australia · SARIG SA Geology 1:100,000 · CC BY 4.0', url:'https://sarigdata.pir.sa.gov.au/geoserver/wfs?service=WFS&request=GetCapabilities'},
  ]},
  {slug:'mclaren-vale', reviewed:'2026-12-19', label:'맥라렌 베일 와인 지도', region:'mclaren-vale', sources:[
    {name:'Wine Australia · McLaren Vale', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/mclaren-vale-geographical-indication'},
    {name:'Wine Australia · Shiraz and blends', url:'https://www.wineaustralia.com/getmedia/fb764362-a507-47f6-a079-44bfd8a86465/AWD_Shiraz_FacilGuide_RV.pdf?ext=.pdf'},
    {name:'Geological Survey of South Australia · SARIG SA Geology 1:100,000 · CC BY 4.0', url:'https://sarigdata.pir.sa.gov.au/geoserver/wfs?service=WFS&request=GetCapabilities'},
  ]},
  {slug:'margaret-river', reviewed:'2026-12-19', label:'마거릿 리버 와인 지도', region:'margaret-river', sources:[
    {name:'Wine Australia · Margaret River', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/margaret-river-geographical-indication'},
    {name:'Margaret River Wine Association · Climate & Coastal Influence', url:'https://margaretriver.wine/climate/'},
    {name:'Wine Australia · Semillon and Sauvignon Blanc', url:'https://www.wineaustralia.com/getmedia/2271bb09-fa7b-4238-b2e8-632452ca3020/AWD_SemSauvBlanc_FacilitatorGuide_1.pdf'},
  ]},
  {slug:'yarra-valley', reviewed:'2026-12-19', label:'야라 밸리 와인 지도', region:'yarra-valley', sources:[
    {name:'Wine Australia · Yarra Valley', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/yarra-valley-geographical-indication'},
    {name:'Wine Yarra Valley · Our Wine Region', url:'https://wineyarravalley.com.au/yarra-valley-wine-region/'},
  ]},
  {slug:'tasmania', reviewed:'2026-12-19', label:'태즈메이니아 와인 지도', region:'tasmania', sources:[
    {name:'Wine Australia · Tasmania', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/tasmania-geographical-indication'},
    {name:'Wine Australia · Tasmania Facilitator Guide', url:'https://www.wineaustralia.com/getmedia/28533e0f-d6fd-47b9-841e-c73be266e70a/AWD_Tasmania_FacilitatorGuide_1.pdf?ext=.pdf'},
    {name:'Wine Tasmania · Wine Trails 2026', url:'https://winetasmania.com.au/uploads/general/2026-Wine-Trails-compressed.pdf'},
    {name:'Wine Tasmania · Welcome to Pinot Isle', url:'https://winetasmania.com.au/best-pinot-noir'},
  ]},
  {slug:'hunter', reviewed:'2026-12-19', label:'헌터 와인 지도', region:'hunter', sources:[
    {name:'Wine Australia · Hunter', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/hunter-geographical-indication'},
    {name:'Wine Australia · Pokolbin', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/pokolbin-geographical-indication'},
    {name:'Wine Australia · Broke Fordwich', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/broke-fordwich-geographical-indication'},
    {name:'Wine Australia · Upper Hunter Valley', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/upper-hunter-valley-geographical-indication'},
  ]},
  {slug:'great-southern', reviewed:'2026-12-18', label:'그레이트 서던 와인 지도', region:'great-southern', sources:[
    {name:'Wine Australia · Great Southern Geographical Indication', url:'https://www.wineaustralia.com/australias-wine-sector/geographical-indications/great-southern-geographical-indication'},
    {name:'Geographical Indications of Australia, © Wine Australia · CC BY 4.0', url:'https://services6.arcgis.com/s8j6JbJJCqmhNgh7/ArcGIS/rest/services/Wine_Geographical_Indications_Australia/FeatureServer'},
    {name:'Singlefile Wines · Denmark', url:'https://singlefilewines.com/pages/denmark'},
  ]},
  {slug:'etna', reviewed:'2026-12-04', label:'에트나 와인 지도', region:'etna', sources:[
    {name:"Consorzio · Etna DOC specification (28 Feb 2023)", url:"https://thewinesofetna.com/wp-content/uploads/2023/03/DOC_ETNA___Disciplinare_28_02_23.pdf"},
    {name:"Consorzio Etna DOC · overview map", url:"https://wineinsicilycom.cdn-immedia.net/wp-content/uploads/2022/02/EXE_MAPPA_DOC_ETNA_IT.pdf"},
  ]},
  {slug:'priorat', reviewed:'2026-12-13', label:'프리오랏 와인 지도', region:'priorat', sources:[
    {name:"MAPA · Zonas de Calidad Diferenciada: Vinos (CC BY 4.0, 2014 revision)", url:"https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos"},
    {name:"DOQ Priorat · The names of the land", url:"https://www.doqpriorat.org/els-noms-de-la-terra/"},
    {name:"DOQ Priorat · Classified vineyards registry (June 2022)", url:"https://www.doqpriorat.org/wp-content/uploads/2022/06/VinyaClassificada.pdf"},
    {name:"DOQ Priorat · GIS viewer", url:"https://gis2.moval.es/doqpriorat/visor/"},
  ]},
  {slug:'ribera-del-duero', reviewed:'2026-12-04', label:'리베라 델 두에로 와인 지도', region:'ribera', sources:[
    {name:"Ribera del Duero · DO specification (2023)", url:"https://www.riberadelduero.es/sites/default/files/2023-08/PLIEGO_DOUE%2031-07-23_0.pdf"},
    {name:"ITACyL · Agroclimatic atlas (DO boundary 2020)", url:"https://atlas.itacyl.es/descarga"},
    {name:"ITACyL · Municipal reference boundaries", url:"https://servicios.itacyl.es/arcgis/rest/services/MCSNCyL/MapServer/1"},
  ]},
  {slug:'rioja', reviewed:'2026-12-08', label:'리오하 와인 지도', region:'rioja', sources:[
    {name:"Consejo Regulador DOCa Rioja · Pliego de condiciones (AM13, 2025)", url:"https://riojawine.com/wp-content/uploads/2025/11/pliego-de-condiciones-am13.pdf"},
    {name:"Consejo Regulador DOCa Rioja · Rioja Oriental", url:"https://riojawine.com/en-us/production-areas/rioja-oriental/"},
    {name:"MAPA · Zonas de Calidad Diferenciada: Vinos (CC BY 4.0)", url:"https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos"},
    {name:"IGN España · Administrative units (CC BY 4.0)", url:"https://api-features.ign.es/collections/administrativeunit"},
    {name:"BOE · Orden APA/994/2026, Viñedos Singulares", url:"https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-19834"},
    {name:"MAPA · Three new Viñedos Singulares, 167 in total (24 Sep 2026)", url:"https://www.mapa.gob.es/dam/mapa/contenido/prensa/notas-de-prensa/documentos/documentos-2026/26-09-24-vi-edos-singulares-2026.pdf"},
  ]},
  {slug:'galicia', reviewed:'2026-12-16', label:'갈리시아 와인 지도', region:'galicia', sources:[
    {name:"Simone Popov & Ben Baranowski · Galicia V.2 (Between 2 Worlds)", url:"https://b2w.wine"},
    {name:"Ministerio de Agricultura, Pesca y Alimentación (MAPA) · Zonas de Calidad Diferenciada: Vinos (2014, CC BY 4.0)", url:"https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos"},
    {name:"AGACAL · DOP Rías Baixas (2024-07)", url:"https://agacal.xunta.gal/sites/default/files/calidade-alimentaria/vinos/PC_DOP_Rias_Baixas_julio_2024_ESP.pdf"},
    {name:"Xunta de Galicia · DOP Ribeira Sacra (2024-05)", url:"https://www.xunta.gal/dog/Publicados/2024/20240516/AnuncioG0528-070524-0001_es.html"},
  ]},
] as const;
/** `hold` marks a generated page that fails the minimum quality bar (web/guideQuality.ts, #12): it is noindex and left out of the sitemap, hreflang and internal link lists. */
export type RegionGuide = {slug:string; label:string; region:string; sources:readonly {name:string;url:string}[]; reviewed?:string; item?:{kind:string;id:string}; hold?:string};
export const ALL_GUIDES: readonly RegionGuide[] = [...REGION_GUIDES, ...entities];
const listed = (g:RegionGuide) => !g.hold;
/** Region guides that are indexed and linked. */
export const LISTED_REGION_GUIDES: readonly RegionGuide[] = REGION_GUIDES.filter(listed);
export const LISTED_GUIDES: readonly RegionGuide[] = ALL_GUIDES.filter(listed);
/** Village, climat and producer guides: reachable from the homepage and sitemap, not only through their parent region guide. */
export const LISTED_ENTITY_GUIDES: readonly RegionGuide[] = LISTED_GUIDES.filter(g => g.item);
/** Guides that link to `guide`'s page: its region guide, siblings in the same region, then a few other regions. */
export function relatedGuides(guide:RegionGuide): readonly RegionGuide[] {
  const others = LISTED_GUIDES.filter(g => g.slug !== guide.slug);
  if (!guide.item) return [...others.filter(g => !g.item), ...others.filter(g => g.item && g.region === guide.region)];
  const parent = others.filter(g => !g.item && g.region === guide.region);
  const siblings = others.filter(g => g.item && g.region === guide.region).slice(0, 8);
  return [...parent, ...siblings, ...others.filter(g => !g.item && g.region !== guide.region).slice(0, 4)];
}
export const guidePath = (lang:GuideLanguage, slug:RegionGuide['slug']) => `/${lang}/${ALL_GUIDES.find(g=>g.slug===slug)?.item?.kind==='producer'?'producers':'regions'}/${slug}`;
/** Every generated guide page. */
export const GUIDE_PATHS = GUIDE_LANGUAGES.flatMap(lang => ALL_GUIDES.map(g => guidePath(lang,g.slug)));
/** Guide pages listed in the sitemap: those without a hold. */
export const SITEMAP_GUIDE_PATHS = GUIDE_LANGUAGES.flatMap(lang => LISTED_GUIDES.map(g => guidePath(lang,g.slug)));
export function findGuide(path:string) {
  for (const lang of GUIDE_LANGUAGES) for (const guide of ALL_GUIDES) {
    if (path === guidePath(lang,guide.slug)) return {lang,guide};
  }
  return null;
}

export function guideMapHref(lang:GuideLanguage, guide:RegionGuide) {
  const params=new URLSearchParams({lang,region:guide.region});
  if (guide.item?.kind === "origin" || guide.item?.kind === "origin-unit") params.set("focus", guide.item.id);
  else if(guide.item){params.set("kind",guide.item.kind);params.set("id",guide.item.id);}
  return `/?${params}`;
}

/** Map-free pages with a static, language-specific URL (#2). English is the default at the unprefixed path (x-default); Korean and Japanese use /{lang}/…. */
export const INFO_PAGES = ['guide', 'about', 'privacy', 'terms', 'refund', 'contact', 'releases'] as const;
export type InfoPage = typeof INFO_PAGES[number];
export const infoPath = (lang:GuideLanguage, id:InfoPage) => lang === 'en' ? `/${id}` : `/${lang}/${id}`;
export const INFO_PATHS = GUIDE_LANGUAGES.flatMap(lang => INFO_PAGES.map(id => infoPath(lang,id)));
export function findInfoPage(path:string) {
  for (const lang of GUIDE_LANGUAGES) for (const id of INFO_PAGES) if (path === infoPath(lang,id)) return {lang,id};
  return null;
}
