import {describe,expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import {ORIGIN_CATALOG,ORIGINS,euOriginScheme} from './origins';
import {OriginClassification} from './components/ItalyGuide';
import {REGION_LIST} from './regions';
import {regionalContext} from './map/regionBoundaryLayers';
import {visibleLegendRows} from './map/legend';
import rawContext from '../public/data/italy-context.geojson?raw';

describe('source-backed origin registry',()=>{
 it('maps stable IDs to navigation without positional array coupling',()=>{
  expect(ORIGIN_CATALOG.version).toBe(1);
  for(const origin of ORIGIN_CATALOG.origins) {
   expect(REGION_LIST.find(r=>r.id===origin.region_id)).toBeDefined();
   if(origin.designation!=="IGT")expect(REGION_LIST.find(r=>r.id===origin.region_id)?.originClassification).toBe(origin);
   if(["barolo","barbaresco","chianti-classico"].includes(origin.id))expect(origin.boundary).toMatchObject({meaning:"appellation",license:"CC-BY-4.0",approx:false});
   else if(origin.id==="etna")expect(origin.boundary).toMatchObject({meaning:"appellation",approx:true,license:"not-specified"});
   else expect(origin.boundary).toBeNull();
   expect(['not_collected','partial','complete']).toContain(origin.units_status);
   expect(origin.sources.length).toBeGreaterThan(0);
   for(const source of origin.sources) {
    expect(source.url).toMatch(/^https:\/\//);expect(source.accessed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(['official','secondary']).toContain(source.type);
   }
  }
 });
 it('supports IGT without treating it as PDO or a vineyard rank',()=>{
  expect(euOriginScheme('DOCG')).toBe('DOP / PDO');
  expect(euOriginScheme('DOC')).toBe('DOP / PDO');
  expect(euOriginScheme('IGT')).toBe('IGP / PGI');
  const html=renderToStaticMarkup(createElement(OriginClassification,{example:{...ORIGINS.barolo,designation:'IGT'}}));
  expect(html).toContain('IGP / PGI');expect(html).not.toContain('DOP / PDO');
 });
});
describe('Italy common map context',()=>{
 it('collects twenty explicitly administrative reference regions, never wine polygons',()=>{
  const fc=JSON.parse(rawContext);
  expect(fc.provenance.regions).toBe(20);expect(fc.provenance.sha256).toHaveLength(64);
  const areas=fc.features.filter((f:{geometry:{type:string}})=>f.geometry.type!=='Point');
  expect(areas).toHaveLength(20);expect(fc.features).toHaveLength(40);
  for(const f of areas) {
   expect(f.properties.kind).toBe('administrative_reference');expect(f.properties.approx).toBe(true);
   expect(f.properties.license).toBe('public-domain');expect(f.properties).not.toHaveProperty('designation');
  }
  expect(areas.map((f:{properties:{name:string}})=>f.properties.name)).toEqual(expect.arrayContaining(['Piemonte','Toscana','Sicilia']));
 });
 it('deduplicates context for all destinations, hides it at detailed zoom, and keeps its own legend',()=>{
  const context=regionalContext(REGION_LIST,true);
  expect(Object.keys(context.sources)).toEqual(['italy-context']);
  expect(context.layers.map(l=>l.type)).toEqual(['fill','line','symbol']);
  expect(context.layers[0].paint).toMatchObject({'fill-color':'#8899a5','fill-opacity':['interpolate',['linear'],['zoom'],8,0.2,8.5,0]});
  expect(context.layers[1].paint).toMatchObject({'line-color':'#8899a5','line-width':1});
  expect(context.layers.every(l=>l.maxzoom===8.5)).toBe(true);
  const rows=visibleLegendRows({layers:['italy-context-outline'],avaRegions:[]},'satellite',{});
  expect(rows).toHaveLength(1);expect(rows[0].name).toBe('행정 참고 경계');
  expect(rows[0].note).toContain('DOC·DOCG 경계나 밭 경계가 아닙니다');
 });
});
