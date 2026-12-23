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
  {slug:'montalcino', reviewed:'2026-12-23', label:'몬탈치노 와인 지도', region:'montalcino', sources:[
    {name:"Consorzio del Vino Brunello di Montalcino · Territory", url:"https://consorziobrunellodimontalcino.it/en/567/territory"},
    {name:"Regione Toscana · Zone di produzione vini (CC BY 4.0)", url:"https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip"},
  ]},
  {slug:'bolgheri', reviewed:'2026-12-23', label:'볼게리 와인 지도', region:'bolgheri', sources:[
    {name:"Bolgheri DOC · Disciplinare (DM 3 November 2021)", url:"https://aisitalia.it/Disciplinari/Toscana/DOC/Bolgheri.pdf"},
    {name:"Regione Toscana · Zone di produzione vini (CC BY 4.0)", url:"https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip"},
  ]},
  {slug:'alto-adige', reviewed:'2026-12-23', label:'알토 아디제 와인 지도', region:'alto-adige', sources:[
    {name:"Alto Adige DOC · Disciplinare (2019)", url:"https://assets-eu-01.kc-usercontent.com/787a0907-db8e-01b4-1d53-09d7e342892f/74a40e88-5112-403b-a8c3-e4e2ad1ef211/(1)_2020_01_31_Disciplinare%20Alto%20Adige.pdf"},
    {name:"Provincia autonoma di Bolzano · DOC and IGT zones (CC0)", url:"https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:DOCAndIGTZones"},
    {name:"Provincia autonoma di Bolzano · Additional geographical units (CC0)", url:"https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:AdditionalGeographicalLocations"},
    {name:"Südtirol Wein · UGA names and map", url:"https://www.suedtirolwein.com/images/publikationen/folder_de.pdf"},
    {name:"Candiago et al. (2022) · Wine PDO inventory of Europe", url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC9276794/"},
  ]},
  {slug:'valpolicella', reviewed:'2026-12-23', label:'발폴리첼라 와인 지도', region:'valpolicella', sources:[
    {name:"Consorzio Vini Valpolicella · The area", url:"https://www.consorziovalpolicella.it/en/the-area/"},
    {name:"Candiago et al. (2022) · Wine PDO inventory of Europe", url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC9276794/"},
  ]},
  // These four draw one outline each, below the minimum of mapped areas.
  {slug:'montepulciano', reviewed:'2026-12-23', label:'몬테풀치아노 와인 지도', region:'montepulciano', hold:'mapped-areas', sources:[
    {name:"Consorzio del Vino Nobile di Montepulciano · Territory", url:"https://www.consorziovinonobile.it/territory/"},
    {name:"Consorzio del Vino Nobile di Montepulciano · Production rules", url:"https://www.consorziovinonobile.it/disciplinaries/"},
    {name:"Consorzio del Vino Nobile di Montepulciano · Zoning and Pievi", url:"https://www.consorziovinonobile.it/zonazione-en/"},
    {name:"Consorzio del Vino Nobile di Montepulciano · History of the name", url:"https://www.consorziovinonobile.it/vino-nobile-di-montepulciano/"},
    {name:"Regione Toscana · Zone di produzione vini (CC BY 4.0)", url:"https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip"},
  ]},
  {slug:'soave', reviewed:'2026-12-23', label:'소아베 와인 지도', region:'soave', hold:'mapped-areas', sources:[
    {name:"Consorzio Tutela Vini Soave · Regulations", url:"https://www.ilsoave.com/en/regulations/"},
    {name:"Consorzio Tutela Vini Soave · Soils", url:"https://www.ilsoave.com/en/soils/"},
    {name:"Consorzio Tutela Vini Soave · The UGA map", url:"https://www.ilsoave.com/en/the-cru-map/"},
    {name:"Candiago et al. (2022) · Wine PDO inventory of Europe", url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC9276794/"},
  ]},
  {slug:'conegliano-valdobbiadene', reviewed:'2026-12-23', label:'코넬리아노 발도비아데네 와인 지도', region:'conegliano-valdobbiadene', hold:'mapped-areas', sources:[
    {name:"Consorzio Conegliano Valdobbiadene · Area of origin", url:"https://www.prosecco.it/en/area-of-origin/"},
    {name:"Consorzio Conegliano Valdobbiadene · The denomination", url:"https://www.prosecco.it/en/conegliano-valdobbiadene-prosecco-superiore-docg/"},
    {name:"Consorzio Conegliano Valdobbiadene · Types of wine", url:"https://www.prosecco.it/en/conegliano-valdobbiadene-prosecco-superiore-docg/types-of-wine/"},
    {name:"Consorzio Conegliano Valdobbiadene · Academy", url:"https://www.prosecco.it/en/academy/"},
    {name:"Consorzio Conegliano Valdobbiadene · UNESCO landscape", url:"https://www.prosecco.it/en/area-of-origin/unesco/"},
    {name:"Colline del Prosecco UNESCO · Universal values", url:"https://collineconeglianovaldobbiadene.it/valori-universali/"},
    {name:"Candiago et al. (2022) · Wine PDO inventory of Europe", url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC9276794/"},
  ]},
  {slug:'franciacorta', reviewed:'2026-12-23', label:'프란차코르타 와인 지도', region:'franciacorta', hold:'mapped-areas', sources:[
    {name:"Consorzio Franciacorta · Regulations", url:"https://franciacorta.wine/en/consortium/regulations/"},
    {name:"Consorzio Franciacorta · Geology and climate", url:"https://franciacorta.wine/en/wine/geology-climate/"},
    {name:"Consorzio Franciacorta · Method", url:"https://franciacorta.wine/en/wine/method/"},
    {name:"Candiago et al. (2022) · Wine PDO inventory of Europe", url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC9276794/"},
  ]},
  // Portugal: madeira stays on `hold` because its three origins share one outline and it has no sub-regions.
  {slug:'douro', reviewed:'2026-12-22', label:'도루 와인 지도', region:'douro', sources:[
    {name:"IVV · Caderno de especificações DO Douro", url:"https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Douro.pdf"},
    {name:"Decreto-Lei n.º 254/98 · Região Demarcada do Douro", url:"https://faolex.fao.org/docs/pdf/por23920.pdf"},
    {name:"Direção-Geral do Território (DGT) · Carta Administrativa Oficial de Portugal (CAOP2025)", url:"https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop"},
  ]},
  {slug:'vinho-verde', reviewed:'2026-12-22', label:'비뉴 베르드 와인 지도', region:'vinho-verde', sources:[
    {name:"IVV · Caderno de especificações DO Vinho Verde", url:"https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Vinho-Verde.pdf"},
    {name:"Portaria n.º 152/2015 · DO Vinho Verde", url:"https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf"},
    {name:"Direção-Geral do Território (DGT) · Carta Administrativa Oficial de Portugal (CAOP2025)", url:"https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop"},
  ]},
  {slug:'dao', reviewed:'2026-12-22', label:'당 와인 지도', region:'dao', sources:[
    {name:"IVV · Caderno de especificações DO Dão", url:"https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Dao.pdf"},
    {name:"Decreto-Lei n.º 376/93 · Região Demarcada do Dão", url:"https://faolex.fao.org/docs/pdf/por26220.pdf"},
    {name:"IVV · Caderno de especificações DO Lafões", url:"https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Lafoes.pdf"},
    {name:"Direção-Geral do Território (DGT) · Carta Administrativa Oficial de Portugal (CAOP2025)", url:"https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop"},
  ]},
  {slug:'madeira', reviewed:'2026-12-22', label:'마데이라 와인 지도', region:'madeira', hold:'mapped-areas', sources:[
    {name:"IVV · Caderno de especificações DO Madeira", url:"https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Madeira.pdf"},
    {name:"Portaria n.º 40/2015 · Região Autónoma da Madeira", url:"https://joram.madeira.gov.pt/joram/1serie/Ano%20de%202015/ISerie-028-2015-02-13sup2.pdf"},
    {name:"Direção-Geral do Território (DGT) · Carta Administrativa Oficial de Portugal (CAOP2025)", url:"https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop"},
  ]},
  {slug:'portugal-wine-regions', reviewed:'2026-12-22', label:'포르투갈 와인 지도', region:'portugal', sources:[
    {name:"IVV · Cadernos de especificações", url:"https://www.ivv.gov.pt/tipologia_documentos/cadernos-de-especificacoes/"},
    {name:"Decreto-Lei n.º 265/98 · Alentejo", url:"https://faolex.fao.org/docs/pdf/por23946.pdf"},
    {name:"Portaria n.º 57/2021 · DO da região de Lisboa", url:"https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf"},
    {name:"Portaria n.º 783/2009 · DO Palmela", url:"https://vinhosdesetubal.pt/wp-content/uploads/2017/08/Legislacao_DOPalmela.pdf"},
    {name:"Portaria n.º 118/2014 · DO Setúbal", url:"https://informador.pt/legislacao/diploma/portaria-n-o-118-2014/"},
    {name:"Portaria n.º 30/2019 · Açores", url:"https://jo.azores.gov.pt/api/public/ato/110031fe-e785-4bf1-94e4-3a9393751dd0/pdfOriginal"},
    {name:"Direção-Geral do Território (DGT) · Carta Administrativa Oficial de Portugal (CAOP2025)", url:"https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop"},
  ]},
  {slug:'wachau', reviewed:'2026-12-23', label:'바하우 와인 지도', region:'wachau', sources:[
    {name:'Österreich Wein · Wachau', url:'https://www.oesterreichwein.at/unser-wein/weinbaugebiete/niederoesterreich/wachau'},
    {name:'Austrian Wine · Regional typicity (DAC)', url:'https://www.austrianwine.com/our-wine/strategy-for-origin-marketing/qualitaetswein-with-regional-typicity-dac'},
    {name:'Land Niederösterreich · Weinbau Rieden', url:'https://www.noe.gv.at/noe/OGD_Detailseite.html?id=a22e57c2-bbb0-4fb9-a731-b7f675e48476'},
    {name:'Weingesetz 2009 § 21', url:'https://gesetzefinden.at/bundesrecht/bundesgesetze/20006524/para-21'},
    {name:'Candiago et al. 2022 · EU wine PDO inventory', url:'https://doi.org/10.1038/s41597-022-01513-0'},
  ]},
  {slug:'kamptal', reviewed:'2026-12-23', label:'캄프탈 와인 지도', region:'kamptal', sources:[
    {name:'Austrian Wine · Kamptal', url:'https://www.austrianwine.com/our-wine/winegrowing-regions/niederoesterreich-lower-austria/kamptal'},
    {name:'Austrian Wine · Regional typicity (DAC)', url:'https://www.austrianwine.com/our-wine/strategy-for-origin-marketing/qualitaetswein-with-regional-typicity-dac'},
    {name:'Land Niederösterreich · Weinbau Rieden', url:'https://www.noe.gv.at/noe/OGD_Detailseite.html?id=a22e57c2-bbb0-4fb9-a731-b7f675e48476'},
    {name:'Weingesetz 2009 § 21', url:'https://gesetzefinden.at/bundesrecht/bundesgesetze/20006524/para-21'},
    {name:'Candiago et al. 2022 · EU wine PDO inventory', url:'https://doi.org/10.1038/s41597-022-01513-0'},
  ]},
  {slug:'kremstal', reviewed:'2026-12-23', label:'크렘스탈 와인 지도', region:'kremstal', sources:[
    {name:'Austrian Wine · Kremstal', url:'https://www.austrianwine.com/our-wine/winegrowing-regions/niederoesterreich-lower-austria/kremstal'},
    {name:'Austrian Wine · Regional typicity (DAC)', url:'https://www.austrianwine.com/our-wine/strategy-for-origin-marketing/qualitaetswein-with-regional-typicity-dac'},
    {name:'Land Niederösterreich · Weinbau Rieden', url:'https://www.noe.gv.at/noe/OGD_Detailseite.html?id=a22e57c2-bbb0-4fb9-a731-b7f675e48476'},
    {name:'Weingesetz 2009 § 21', url:'https://gesetzefinden.at/bundesrecht/bundesgesetze/20006524/para-21'},
    {name:'Candiago et al. 2022 · EU wine PDO inventory', url:'https://doi.org/10.1038/s41597-022-01513-0'},
  ]},
  {slug:'austria-wine-regions', reviewed:'2026-12-23', label:'오스트리아 와인 지도', region:'austria', sources:[
    {name:'Austrian Wine · Winegrowing regions', url:'https://www.austrianwine.com/our-wine/winegrowing-regions'},
    {name:'Austrian Wine · Regional typicity (DAC)', url:'https://www.austrianwine.com/our-wine/strategy-for-origin-marketing/qualitaetswein-with-regional-typicity-dac'},
    {name:'Weingesetz 2009 § 21', url:'https://gesetzefinden.at/bundesrecht/bundesgesetze/20006524/para-21'},
    {name:'Regulation (EU) 2024/3227 · Vulkanland Steiermark', url:'https://eur-lex.europa.eu/eli/reg_impl/2024/3227/oj/eng/pdf'},
    {name:'Land Niederösterreich · Weinbau Rieden', url:'https://www.noe.gv.at/noe/OGD_Detailseite.html?id=a22e57c2-bbb0-4fb9-a731-b7f675e48476'},
    {name:'Land Burgenland · Weinbauriede Burgenland', url:'https://geometadatensuche.inspire.gv.at/metadatensuche/srv/api/records/0d85d834-248b-41d6-b645-b95f57b1e2b3'},
    {name:'Candiago et al. 2022 · EU wine PDO inventory', url:'https://doi.org/10.1038/s41597-022-01513-0'},
  ]},
  {slug:'maipo-valley', reviewed:'2026-12-22', label:'마이포 밸리 와인 지도', region:'maipo', sources:[
    {name:"SAG · Decreto 464 de 1994, zonificación vitícola", url:"https://sag.cl/sites/default/files/decreto_ndeg_464.pdf"},
    {name:"iura.cl · Decreto 464, artículo 1", url:"https://iura.cl/dto-464-minagri/1"},
    {name:"chilemapas · INE comunas 2017 (CC BY-SA 4.0)", url:"https://github.com/pachadotdev/chilemapas"},
  ]},
  {slug:'colchagua-valley', reviewed:'2026-12-22', label:'콜차과 밸리 와인 지도', region:'colchagua', sources:[
    {name:"SAG · Decreto 464 de 1994, zonificación vitícola", url:"https://sag.cl/sites/default/files/decreto_ndeg_464.pdf"},
    {name:"iura.cl · Decreto 464, artículo 1", url:"https://iura.cl/dto-464-minagri/1"},
    {name:"chilemapas · INE comunas 2017 (CC BY-SA 4.0)", url:"https://github.com/pachadotdev/chilemapas"},
  ]},
  {slug:'chile-wine-map', reviewed:'2026-12-22', label:'칠레 와인 지도', region:'chile-wine', sources:[
    {name:"SAG · Decreto 464 de 1994, zonificación vitícola", url:"https://sag.cl/sites/default/files/decreto_ndeg_464.pdf"},
    {name:"Diario Oficial · 14-05-2025, modifica Decreto 464", url:"https://www.diariooficial.interior.gob.cl/publicaciones/2025/05/14/44148/01/2643653.pdf"},
    {name:"iura.cl · Decreto 464, artículo 1", url:"https://iura.cl/dto-464-minagri/1"},
    {name:"chilemapas · INE comunas 2017 (CC BY-SA 4.0)", url:"https://github.com/pachadotdev/chilemapas"},
  ]},
  {slug:'mendoza', reviewed:'2026-12-22', label:'멘도사 와인 지도', region:'mendoza', sources:[
    {name:"INV · I.G. y D.O.C. de la República Argentina (2024)", url:"https://www.argentina.gob.ar/sites/default/files/i.g._y_d.o.c._de_la_republica_argentina18_de_abril_2024.pdf"},
    {name:"INV · Resolución C.32/2002", url:"https://www.argentina.gob.ar/normativa/nacional/norma-79896/texto"},
    {name:"Instituto Geográfico Nacional · Capas SIG", url:"https://www.ign.gob.ar/NuestrasActividades/InformacionGeoespacial/CapasSIG"},
  ]},
  {slug:'uco-valley', reviewed:'2026-12-22', label:'우코 밸리 와인 지도', region:'uco-valley', sources:[
    {name:"INV · I.G. y D.O.C. de la República Argentina (2024)", url:"https://www.argentina.gob.ar/sites/default/files/i.g._y_d.o.c._de_la_republica_argentina18_de_abril_2024.pdf"},
    {name:"INV · Resolución C.37/2002", url:"https://www.argentina.gob.ar/normativa/nacional/norma-80806/texto"},
    {name:"Instituto Geográfico Nacional · Capas SIG", url:"https://www.ign.gob.ar/NuestrasActividades/InformacionGeoespacial/CapasSIG"},
  ]},
  {slug:'argentina-wine-map', reviewed:'2026-12-22', label:'아르헨티나 와인 지도', region:'argentina-wine', sources:[
    {name:"INV · I.G. y D.O.C. de la República Argentina (2024)", url:"https://www.argentina.gob.ar/sites/default/files/i.g._y_d.o.c._de_la_republica_argentina18_de_abril_2024.pdf"},
    {name:"INV · Resolución C.32/2002", url:"https://www.argentina.gob.ar/normativa/nacional/norma-79896/texto"},
    {name:"INV · Resolución C.37/2002", url:"https://www.argentina.gob.ar/normativa/nacional/norma-80806/texto"},
    {name:"Instituto Geográfico Nacional · Capas SIG", url:"https://www.ign.gob.ar/NuestrasActividades/InformacionGeoespacial/CapasSIG"},
  ]},
  // Germany: eight curated regions with one outline each, below the minimum of mapped areas.
  {slug:'mosel', reviewed:'2026-12-23', label:'모젤 와인 지도', region:'mosel', hold:'mapped-areas', sources:[
    {name:"German Wine Institute · Mosel", url:"https://www.winesofgermany.com/our-regions/growing-area/72/mosel"},
    {name:"Landwirtschaftskammer Rheinland-Pfalz · Weinlagen (dl-de/by-2-0)", url:"https://weinlagen.lwk-rlp.de/portal/funktionen-anleitung/download.html"},
    {name:"ldproxy · Vineyards in Rhineland-Palatinate, dataset documentation and 2021-10-06 copy", url:"https://github.com/ldproxy/ldproxy/tree/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards"},
  ]},
  {slug:'pfalz', reviewed:'2026-12-23', label:'팔츠 와인 지도', region:'pfalz', hold:'mapped-areas', sources:[
    {name:"German Wine Institute · Pfalz", url:"https://www.winesofgermany.com/our-regions/growing-area/68/pfalz"},
    {name:"Landwirtschaftskammer Rheinland-Pfalz · Weinlagen (dl-de/by-2-0)", url:"https://weinlagen.lwk-rlp.de/portal/funktionen-anleitung/download.html"},
    {name:"ldproxy · Vineyards in Rhineland-Palatinate, dataset documentation and 2021-10-06 copy", url:"https://github.com/ldproxy/ldproxy/tree/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards"},
  ]},
  {slug:'rheinhessen', reviewed:'2026-12-23', label:'라인헤센 와인 지도', region:'rheinhessen', hold:'mapped-areas', sources:[
    {name:"German Wine Institute · Rheinhessen", url:"https://www.winesofgermany.com/our-regions/growing-area/70/rheinhessen"},
    {name:"Landwirtschaftskammer Rheinland-Pfalz · Weinlagen (dl-de/by-2-0)", url:"https://weinlagen.lwk-rlp.de/portal/funktionen-anleitung/download.html"},
    {name:"ldproxy · Vineyards in Rhineland-Palatinate, dataset documentation and 2021-10-06 copy", url:"https://github.com/ldproxy/ldproxy/tree/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards"},
  ]},
  {slug:'nahe', reviewed:'2026-12-23', label:'나헤 와인 지도', region:'nahe', hold:'mapped-areas', sources:[
    {name:"German Wine Institute · Nahe", url:"https://www.winesofgermany.com/our-regions/growing-area/73/nahe"},
    {name:"Landwirtschaftskammer Rheinland-Pfalz · Weinlagen (dl-de/by-2-0)", url:"https://weinlagen.lwk-rlp.de/portal/funktionen-anleitung/download.html"},
    {name:"ldproxy · Vineyards in Rhineland-Palatinate, dataset documentation and 2021-10-06 copy", url:"https://github.com/ldproxy/ldproxy/tree/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards"},
  ]},
  {slug:'ahr', reviewed:'2026-12-23', label:'아르 와인 지도', region:'ahr', hold:'mapped-areas', sources:[
    {name:"German Wine Institute · Ahr", url:"https://www.winesofgermany.com/our-regions/growing-area/64/ahr"},
    {name:"Landwirtschaftskammer Rheinland-Pfalz · Weinlagen (dl-de/by-2-0)", url:"https://weinlagen.lwk-rlp.de/portal/funktionen-anleitung/download.html"},
    {name:"ldproxy · Vineyards in Rhineland-Palatinate, dataset documentation and 2021-10-06 copy", url:"https://github.com/ldproxy/ldproxy/tree/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards"},
  ]},
  {slug:'rheingau', reviewed:'2026-12-23', label:'라인가우 와인 지도', region:'rheingau', hold:'mapped-areas', sources:[
    {name:"German Wine Institute · Rheingau", url:"https://www.winesofgermany.com/our-regions/growing-area/69/rheingau"},
    {name:"Candiago et al. (2022) · A geospatial inventory of regulatory information for wine PDOs in Europe", url:"https://doi.org/10.1038/s41597-022-01513-0"},
  ]},
  {slug:'franken', reviewed:'2026-12-23', label:'프랑켄 와인 지도', region:'franken', hold:'mapped-areas', sources:[
    {name:"German Wine Institute · Franken", url:"https://www.winesofgermany.com/our-regions/growing-area/66/franken"},
    {name:"Candiago et al. (2022) · A geospatial inventory of regulatory information for wine PDOs in Europe", url:"https://doi.org/10.1038/s41597-022-01513-0"},
  ]},
  {slug:'baden', reviewed:'2026-12-23', label:'바덴 와인 지도', region:'baden', hold:'mapped-areas', sources:[
    {name:"German Wine Institute · Baden", url:"https://www.winesofgermany.com/our-regions/growing-area/65/baden"},
    {name:"Candiago et al. (2022) · A geospatial inventory of regulatory information for wine PDOs in Europe", url:"https://doi.org/10.1038/s41597-022-01513-0"},
  ]},
  // New Zealand and South Africa: held because the map names these origins without drawing any of them.
  {slug:'marlborough', reviewed:'2026-12-23', label:'말보로 와인 지도', region:'marlborough', hold:'mapped-areas', sources:[
    {name:"IPONZ GI register · Marlborough", url:"https://www.iponz.govt.nz/get-ip/geographical-indications/register/marlborough/"},
    {name:"New Zealand Winegrowers · Marlborough", url:"https://www.nzwine.com/en/regions/marlborough/"},
    {name:"Marlborough Wine · Climate and subregions", url:"https://www.marlboroughwinenz.com/climate"},
    {name:"Marlborough Wine · Our region", url:"https://www.marlboroughwinenz.com/our-region"},
  ]},
  {slug:'central-otago', reviewed:'2026-12-23', label:'센트럴 오타고 와인 지도', region:'central-otago', hold:'mapped-areas', sources:[
    {name:"IPONZ GI register · Central Otago", url:"https://www.iponz.govt.nz/get-ip/geographical-indications/register/central-otago/"},
    {name:"IPONZ GI register · Bannockburn", url:"https://www.iponz.govt.nz/get-ip/geographical-indications/register/bannockburn/"},
    {name:"New Zealand Winegrowers · Central Otago", url:"https://www.nzwine.com/en/regions/centralotago/"},
    {name:"New Zealand Winegrowers · Central Otago (PDF)", url:"https://www.nzwine.com/media/ntabmd3s/central-otago.pdf"},
    {name:"NZ Winegrower · Sub-regional breakdown (2012)", url:"https://www.ruralnewsgroup.co.nz/wine-grower/wg-general-news/sub-regional-break-down"},
  ]},
  {slug:'hawkes-bay', reviewed:'2026-12-23', label:'혹스 베이 와인 지도', region:'hawkes-bay', hold:'mapped-areas', sources:[
    {name:"IPONZ GI register · Hawke's Bay", url:"https://www.iponz.govt.nz/get-ip/geographical-indications/register/hawkes-bay/"},
    {name:"IPONZ GI register · Central Hawke's Bay", url:"https://www.iponz.govt.nz/get-ip/geographical-indications/register/central-hawkes-bay/"},
    {name:"New Zealand Winegrowers · Hawke's Bay", url:"https://www.nzwine.com/en/regions/hawkesbay/"},
    {name:"Hawke's Bay Wine · Our region", url:"https://hawkesbaywine.co.nz/our-region/"},
    {name:"Hawke's Bay Wine · Our varietals", url:"https://hawkesbaywine.co.nz/our-varietals/"},
  ]},
  {slug:'new-zealand', reviewed:'2026-12-23', label:'뉴질랜드 와인 지도', region:'new-zealand', hold:'mapped-areas', sources:[
    {name:"IPONZ · Geographical indications register", url:"https://www.iponz.govt.nz/get-ip/geographical-indications/register/"},
    {name:"IPONZ GI register · Auckland", url:"https://www.iponz.govt.nz/get-ip/geographical-indications/register/auckland/"},
    {name:"IPONZ GI register · Wairarapa", url:"https://www.iponz.govt.nz/get-ip/geographical-indications/register/wairarapa/"},
    {name:"IPONZ GI register · Canterbury", url:"https://www.iponz.govt.nz/get-ip/geographical-indications/register/canterbury/"},
    {name:"New Zealand Winegrowers · Northland", url:"https://www.nzwine.com/en/regions/northland/"},
    {name:"New Zealand Winegrowers · Auckland", url:"https://www.nzwine.com/en/regions/auckland/"},
    {name:"New Zealand Winegrowers · Gisborne", url:"https://www.nzwine.com/en/regions/gisborne/"},
    {name:"New Zealand Winegrowers · Wairarapa", url:"https://www.nzwine.com/en/regions/wairarapa/"},
    {name:"New Zealand Winegrowers · Nelson", url:"https://www.nzwine.com/en/regions/nelson/"},
    {name:"New Zealand Winegrowers · North Canterbury", url:"https://www.nzwine.com/en/regions/northcanterbury/"},
    {name:"New Zealand Winegrowers · Waitaki Valley", url:"https://www.nzwine.com/en/regions/waitakivalley/"},
  ]},
  {slug:'stellenbosch', reviewed:'2026-12-23', label:'스텔렌보스 와인 지도', region:'stellenbosch', hold:'mapped-areas', sources:[
    {name:"Wines of South Africa · Winelands of South Africa", url:"https://www.wosa.co.za/The-Industry/Winegrowing-Areas/Winelands-of-South-Africa/"},
    {name:"Wines of South Africa · Wine of Origin scheme", url:"https://www.wosa.co.za/The-Industry/Wines-Of-Origin/Wine-Of-Origin-scheme/"},
    {name:"Wines of South Africa · Soil", url:"https://www.wosa.co.za/The-Industry/Terrior/Soil/"},
    {name:"Wines of South Africa · Geology", url:"https://www.wosa.co.za/The-Industry/Terrior/Geology/"},
    {name:"Wines of South Africa · Climate", url:"https://www.wosa.co.za/The-Industry/Terroir/Climate/"},
    {name:"Stellenbosch Wine Routes · Five sub-routes", url:"https://wineroute.co.za/about-us/five-sub-routes/"},
    {name:"Stellenbosch Wine Routes · Helderberg", url:"https://wineroute.co.za/about-us/five-sub-routes/helderberg/"},
    {name:"Stellenbosch Wine Routes · Our story", url:"https://wineroute.co.za/about-us/our-story/"},
    {name:"Board Notice 57 of 2020 · Vlottenburg", url:"https://www.gov.za/sites/default/files/gcis_document/202005/43316bn57.pdf"},
  ]},
  {slug:'swartland', reviewed:'2026-12-23', label:'스와틀랜드 와인 지도', region:'swartland', hold:'mapped-areas', sources:[
    {name:"Wines of South Africa · Winelands of South Africa", url:"https://www.wosa.co.za/The-Industry/Winegrowing-Areas/Winelands-of-South-Africa/"},
    {name:"Wines of South Africa · Geology", url:"https://www.wosa.co.za/The-Industry/Terrior/Geology/"},
    {name:"Swartland Wine and Olive Route · Geology", url:"https://swartlandwineandolives.co.za/swartland-geology/"},
    {name:"Swartland Wine and Olive Route", url:"https://swartlandwineandolives.co.za/"},
    {name:"Board Notice 84 of 2020 · Porseleinberg (application)", url:"https://www.gov.za/sites/default/files/gcis_document/202007/43528bn84.pdf"},
    {name:"Board Notice 181 of 2021 · Piket-Bo-Berg (application)", url:"https://www.gov.za/sites/default/files/gcis_document/202112/45649bn181.pdf"},
  ]},
  {slug:'walker-bay', reviewed:'2026-12-23', label:'워커 베이 와인 지도', region:'walker-bay', hold:'mapped-areas', sources:[
    {name:"Wines of South Africa · Winelands of South Africa", url:"https://www.wosa.co.za/The-Industry/Winegrowing-Areas/Winelands-of-South-Africa/"},
    {name:"Hemel-en-Aarde Wines · Our appellations", url:"https://www.hemelenaardewines.com/our-appellations"},
    {name:"Hemel-en-Aarde Wines · Our story", url:"https://www.hemelenaardewines.com/ourstory"},
    {name:"Board Notice 615 of 2024 · Walker Bay", url:"https://www.gov.za/sites/default/files/gcis_document/202406/50741bn615.pdf"},
    {name:"Board Notice 617 of 2024 · Hemel-en-Aarde Ridge", url:"https://www.gov.za/sites/default/files/gcis_document/202406/50741bn617.pdf"},
  ]},
  {slug:'south-africa', reviewed:'2026-12-23', label:'남아공 와인 지도', region:'south-africa', hold:'mapped-areas', sources:[
    {name:"Wines of South Africa · Winelands of South Africa", url:"https://www.wosa.co.za/The-Industry/Winegrowing-Areas/Winelands-of-South-Africa/"},
    {name:"Wines of South Africa · Wine of Origin scheme", url:"https://www.wosa.co.za/The-Industry/Wines-Of-Origin/Wine-Of-Origin-scheme/"},
    {name:"Vinpro · Wine of Origin map story", url:"https://storymaps.arcgis.com/stories/44a27b45ec0749e0befcce5564ef851a"},
    {name:"Board Notice 20 of 2020 · Greater Cape", url:"https://www.gov.za/sites/default/files/gcis_document/202002/43050bn20.pdf"},
    {name:"Board Notice 486 of 2023 · North West", url:"https://www.gov.za/sites/default/files/gcis_document/202310/49556bn486.pdf"},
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
