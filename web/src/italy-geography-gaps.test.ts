import {expect, it} from 'vitest';
import producers from '../../content/producers.json';
import vineyards from '../../content/us-vineyards.json';
import contradeRaw from '../public/data/etna-contrada-reference.geojson?raw';
import etnaDocRaw from '../public/data/etna-doc-reference.geojson?raw';
import namedShapesRaw from '../../content/us-vineyard-geography.geojson?raw';
import boundaryRaw from '../public/data/chianti-classico-boundary.geojson?raw';
import bolgheriRaw from '../public/data/bolgheri.geojson?raw';
import montalcinoRaw from '../public/data/montalcino.geojson?raw';
import montepulcianoRaw from '../public/data/montepulciano.geojson?raw';
import altoAdigeRaw from '../public/data/alto-adige.geojson?raw';
import franciacortaRaw from '../public/data/franciacorta.geojson?raw';
import valpolicellaRaw from '../public/data/valpolicella.geojson?raw';
import soaveRaw from '../public/data/soave.geojson?raw';
import coneglianoRaw from '../public/data/conegliano-valdobbiadene.geojson?raw';
import unitsRaw from '../public/data/italy-geographical-units.geojson?raw';

type Producer = {
  id: string;
  region: string;
  lonlat?: [number, number] | null;
  coord_src?: string;
  coord_evidence?: string;
  address?: string;
};
type Vineyard = {id: string; region: string; geometry_ids?: string[]};
type Feature = {geometry: {type: string}; properties: {id: string; approx?: boolean; origin_id?: string; kind?: string}};
const isArea = (f: Feature) => f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon';

const rows = producers as Producer[];
const named = vineyards as Vineyard[];
const contrade = JSON.parse(contradeRaw) as {features: Feature[]};
const boundary = JSON.parse(boundaryRaw) as {features: {geometry: {type: string; coordinates: number[][][] | number[][][][]}}[]};

function covers(lon: number, lat: number, area = boundary) {
  const pointInRing = (ring: number[][]) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  const polygon = (coordinates: number[][][]) => pointInRing(coordinates[0]) && coordinates.slice(1).every(hole => !pointInRing(hole));
  return area.features.some(feature => {
    if (feature.geometry.type === 'Polygon') return polygon(feature.geometry.coordinates as number[][][]);
    return (feature.geometry.coordinates as number[][][][]).some(polygon);
  });
}

it('adds only sourced Etna and Chianti producer points and leaves unsourced gaps empty', () => {
  const located = (region: string) => rows.filter(p => p.region === region && p.lonlat);
  expect(located('chianti-classico')).toHaveLength(310);
  expect(rows.filter(p => p.region === 'chianti-classico')).toHaveLength(315);
  expect(located('etna')).toHaveLength(116);
  expect(rows.filter(p => p.region === 'etna')).toHaveLength(150);

  const added: Record<string, {lonlat: [number, number]; src: string}> = {
    'it-chianti-baciateme': {lonlat: [11.1886112, 43.6585495], src: 'osm'},
    'it-chianti-capraia': {lonlat: [11.4534353, 43.4427636], src: 'official-directory'},
    'it-chianti-cennatoio-inter-vineas': {lonlat: [11.3129592, 43.5342237], src: 'official-directory'},
    'it-chianti-maurizio-alongi': {lonlat: [11.4342303, 43.4673074], src: 'official-directory'},
    'etna-directory-feudo-vagliasindi': {lonlat: [15.002794, 37.8890225], src: 'osm'},
    'etna-directory-eduardo-torres-acosta': {lonlat: [15.0308583, 37.8736159], src: 'official-directory'},
    'etna-directory-contino-maria': {lonlat: [15.0858356, 37.6445257], src: 'official-directory'},
    'etna-directory-tenute-mannino-di-plachi': {lonlat: [15.102068, 37.620356], src: 'official-directory'},
    'etna-directory-cantine-di-nessuno': {lonlat: [15.0986845, 37.5105507], src: 'official-directory'},
    'etna-directory-az-agr-vincenzo-trigona': {lonlat: [15.1114094, 37.5703177], src: 'official-directory'},
    'etna-directory-valenti': {lonlat: [15.0374339, 37.8715867], src: 'official-directory'},
    'etna-directory-monaci-delle-terre-nere': {lonlat: [15.1124, 37.6766422], src: 'official-directory'},
    'etna-directory-vita-nova': {lonlat: [15.0384748, 37.8704623], src: 'official-directory'},
    'etna-directory-caruso': {lonlat: [15.0281485, 37.6173532], src: 'official-directory'},
    'etna-directory-vino-nibali': {lonlat: [15.0664723, 37.521856], src: 'official-directory'},
    'etna-directory-di-francesco': {lonlat: [14.9448543, 37.8788599], src: 'official-directory'},
    'etna-directory-pennisi': {lonlat: [15.1214718, 37.882962], src: 'official-directory'},
    'etna-directory-terre-di-nuna': {lonlat: [15.112759, 37.743259], src: 'official-directory'},
    'etna-directory-oro-detna': {lonlat: [15.095017, 37.701851], src: 'official-directory'},
    'etna-directory-distilleria-giovi': {lonlat: [14.9844428, 37.850168], src: 'official-directory'},
    'etna-directory-santa-maria-la-nave': {lonlat: [15.0794391, 37.6577212], src: 'official-directory'},
    'etna-directory-neri': {lonlat: [15.12662, 37.826822], src: 'official-directory'},
    'etna-directory-tenute-orestiadi': {lonlat: [15.1539811, 37.7928386], src: 'official-directory'},
    'etna-directory-antichi-vini-di-sicilia': {lonlat: [15.1469262, 37.7967709], src: 'official-directory'},
    'etna-directory-terrazze-delletna': {lonlat: [14.9814325, 37.8652833], src: 'official-directory'},
    'etna-directory-palmento-carranco': {lonlat: [15.0756623, 37.8944814], src: 'official-directory'},
    'etna-directory-firriato': {lonlat: [15.0622074, 37.8817858], src: 'official-directory'},
    'etna-directory-cottanera': {lonlat: [15.029575, 37.886166], src: 'official-directory'},
    'etna-directory-madaudo': {lonlat: [14.9678525, 37.8774822], src: 'official-directory'},
  };
  for (const [id, want] of Object.entries(added)) {
    const row = rows.find(p => p.id === id);
    expect(row?.lonlat, id).toEqual(want.lonlat);
    expect(row?.coord_src, id).toBe(want.src);
    expect(row?.coord_evidence, id).toMatch(/^https:\/\//);
    expect(row?.address, id).toBeTruthy();
    if (row?.region === 'chianti-classico' && row.lonlat) expect(covers(row.lonlat[0], row.lonlat[1]), id).toBe(true);
  }

  // The producer's correspondence address is outside the DOCG. Do not move it into a UGA.
  const colombaio = rows.find(p => p.id === 'it-chianti-az-colombaio');
  expect(colombaio?.lonlat).toEqual([11.203854, 43.3929521]);
  expect(colombaio?.address).toContain('Strada di Serfignano 3');
  expect(colombaio?.coord_evidence).toContain('24262333');
  expect(covers(...colombaio!.lonlat!)).toBe(false);

  // Town centroids, conflicting pins and ambiguous addresses stay off the map.
  for (const id of ['etna-directory-azienda-agricola-grasso-salvatore', 'etna-directory-ayunta', 'etna-directory-giovanni-rosso', 'etna-directory-berdivino', 'etna-directory-statella', 'etna-directory-papa-maria', 'it-chianti-lacero']) {
    expect(rows.find(p => p.id === id)?.lonlat, id).toBeFalsy();
  }
});

it.each([
  ['bolgheri', bolgheriRaw, 9], ['montalcino', montalcinoRaw, 10], ['montepulciano', montepulcianoRaw, 10],
  ['alto-adige', altoAdigeRaw, 10], ['franciacorta', franciacortaRaw, 10], ['valpolicella', valpolicellaRaw, 10],
  ['soave', soaveRaw, 10], ['conegliano-valdobbiadene', coneglianoRaw, 9],
] as const)('places every sourced %s producer inside its mapped area', (region, raw, count) => {
  const found = rows.filter(p => p.region === region);
  expect(found).toHaveLength(count);
  for (const p of found) {
    expect(covers(...p.lonlat!, JSON.parse(raw)), p.id).toBe(true);
    expect(['official-directory', 'osm'], p.id).toContain(p.coord_src);
    expect(p.coord_evidence, p.id).toMatch(/^https:\/\//);
    expect(p.address, p.id).toBeTruthy();
  }
});

it('distinguishes the official Chianti Classico DOCG and GIS-derived UGA from reference areas', () => {
  expect(boundary.features).toMatchObject([{properties: {
    CODREG: '0000000049', D_DO: 'Chianti Classico DOCG', approx: false, license: 'CC-BY-4.0',
    source_url: 'https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip',
  }}]);
  const units = JSON.parse(unitsRaw) as {features: Feature[]};
  const areas = units.features.filter(f => isArea(f) && f.properties.origin_id === 'chianti-classico' && f.properties.kind === 'UGA');
  expect(areas).toHaveLength(11);
  expect(new Set(areas.map(f => f.properties.id)).size).toBe(11);
  expect(areas.filter(f => f.properties.approx === false).map(f => f.properties.id).sort()).toEqual([
    'chianti-classico-uga-castellina', 'chianti-classico-uga-gaiole', 'chianti-classico-uga-radda',
    'chianti-classico-uga-san-casciano', 'chianti-classico-uga-san-donato-in-poggio',
  ]);
  expect(areas.filter(f => f.properties.approx === true)).toHaveLength(6);
});

it('keeps the Etna DOC approximate and pairs each Contrada area with one reference label', () => {
  expect(JSON.parse(etnaDocRaw).features).toMatchObject([{properties: {approx: true, max_display_zoom: 11}}]);
  const features = contrade.features;
  expect(features).toHaveLength(36);
  const areas = features.filter(isArea).map(f => f.properties.id);
  const labels = features.filter(f => f.geometry.type === 'Point').map(f => f.properties.id);
  expect(new Set(areas).size).toBe(18);
  expect(labels.sort()).toEqual(areas.sort());
  expect(features.every(f => f.properties.approx === true)).toBe(true);
});

it('does not invent named-vineyard boundaries', () => {
  expect(named.filter(v => v.region === 'etna' && v.geometry_ids?.length)).toHaveLength(0);
  expect(named.filter(v => v.region === 'etna')).toHaveLength(11);
  expect(named.filter(v => v.region === 'chianti-classico' && v.geometry_ids?.length)).toHaveLength(29);
  expect(named.filter(v => v.region === 'chianti-classico')).toHaveLength(35);
  // Register plots are exact copies; only shapes traced from producer maps are approximate.
  const shapes = (JSON.parse(namedShapesRaw) as {features: {properties: Record<string, unknown>}[]}).features
    .map(f => f.properties).filter(p => p.region === 'chianti-classico');
  const register = shapes.filter(p => p.location_method === 'official-register');
  expect(shapes).toHaveLength(29);
  expect(register).toHaveLength(7);
  for (const p of register) expect(p).toMatchObject({approx: false, license: 'CC BY', meaning: 'registered_plots_of_same_name', source_url: 'https://dati.toscana.it/dataset/vigneti-regione-toscana'});
  expect(shapes.filter(p => p.location_method === 'map-registration' && p.approx === true)).toHaveLength(22);
});
