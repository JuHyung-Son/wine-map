import {expect, it} from 'vitest';
import producers from '../../content/producers.json';
import vineyards from '../../content/us-vineyards.json';
import contradeRaw from '../public/data/etna-contrada-reference.geojson?raw';
import boundaryRaw from '../public/data/chianti-classico-boundary.geojson?raw';

type Producer = {
  id: string;
  region: string;
  lonlat?: [number, number] | null;
  coord_src?: string;
  coord_evidence?: string;
  address?: string;
};
type Vineyard = {id: string; region: string; geometry_ids?: string[]};
type Feature = {geometry: {type: string}; properties: {approx?: boolean}};

const rows = producers as Producer[];
const named = vineyards as Vineyard[];
const contrade = JSON.parse(contradeRaw) as {features: Feature[]};
const boundary = JSON.parse(boundaryRaw) as {features: {geometry: {type: string; coordinates: number[][][] | number[][][][]}}[]};

function covers(lon: number, lat: number) {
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
  return boundary.features.some(feature => {
    if (feature.geometry.type === 'Polygon') return polygon(feature.geometry.coordinates as number[][][]);
    return (feature.geometry.coordinates as number[][][][]).some(polygon);
  });
}

it('adds only sourced Etna and Chianti producer points and leaves unsourced gaps empty', () => {
  const located = (region: string) => rows.filter(p => p.region === region && p.lonlat);
  expect(located('chianti-classico')).toHaveLength(309);
  expect(rows.filter(p => p.region === 'chianti-classico')).toHaveLength(315);
  expect(located('etna')).toHaveLength(92);
  expect(rows.filter(p => p.region === 'etna')).toHaveLength(150);

  const added: Record<string, {lonlat: [number, number]; src: string}> = {
    'it-chianti-baciateme': {lonlat: [11.1886112, 43.6585495], src: 'osm'},
    'it-chianti-capraia': {lonlat: [11.4534353, 43.4427636], src: 'official-directory'},
    'it-chianti-cennatoio-inter-vineas': {lonlat: [11.3129592, 43.5342237], src: 'official-directory'},
    'it-chianti-maurizio-alongi': {lonlat: [11.4342303, 43.4673074], src: 'official-directory'},
    'etna-directory-feudo-vagliasindi': {lonlat: [15.002794, 37.8890225], src: 'osm'},
  };
  for (const [id, want] of Object.entries(added)) {
    const row = rows.find(p => p.id === id);
    expect(row?.lonlat, id).toEqual(want.lonlat);
    expect(row?.coord_src, id).toBe(want.src);
    expect(row?.coord_evidence, id).toMatch(/^https:\/\//);
    expect(row?.address, id).toBeTruthy();
    if (row?.region === 'chianti-classico' && row.lonlat) expect(covers(row.lonlat[0], row.lonlat[1]), id).toBe(true);
  }

  // Town centroids, a sales shop, and a street center without a housenumber stay off the map.
  for (const id of ['etna-directory-pennisi', 'etna-directory-ayunta', 'etna-directory-oro-detna', 'etna-directory-neri', 'it-chianti-lacero']) {
    expect(rows.find(p => p.id === id)?.lonlat, id).toBeFalsy();
  }
});

it('does not invent Etna Contrada or named-vineyard boundaries', () => {
  const features = contrade.features;
  expect(features).toHaveLength(36);
  expect(features.filter(f => f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon')).toHaveLength(18);
  expect(features.every(f => f.properties.approx === true)).toBe(true);
  expect(named.filter(v => v.region === 'etna' && v.geometry_ids?.length)).toHaveLength(0);
  expect(named.filter(v => v.region === 'etna')).toHaveLength(11);
  expect(named.filter(v => v.region === 'chianti-classico' && v.geometry_ids?.length)).toHaveLength(22);
  expect(named.filter(v => v.region === 'chianti-classico')).toHaveLength(35);
});
