import {describe,expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import {ORIGIN_CATALOG,ORIGINS,euOriginScheme} from './origins';
import {OriginClassification} from './components/ItalyGuide';
import {OriginPanel,OriginUnitPanel} from './components/OriginUnitPanel';
import {REGION_LIST} from './regions';
import {regionalContext} from './map/regionBoundaryLayers';
import {visibleLegendRows} from './map/legend';
import rawContext from '../public/data/italy-context.geojson?raw';

describe('source-backed origin registry',()=>{
 it('maps stable IDs to navigation without positional array coupling',()=>{
  expect(ORIGIN_CATALOG.version).toBe(1);
  for(const origin of ORIGIN_CATALOG.origins) {
   expect(REGION_LIST.find(r=>r.id===origin.region_id)).toBeDefined();
   const region=REGION_LIST.find(r=>r.id===origin.region_id);
   if(origin.country==="IT" && origin.designation!=="IGT" && !region?.boundary?.byOrigin)expect(REGION_LIST.find(r=>r.id===origin.region_id)?.originClassification).toBe(origin);
   expect(!!origin.names_only,origin.id).toBe(["NZ","ZA"].includes(origin.country));
   if(origin.names_only)expect(origin.boundary,origin.id).toBeNull();
   else if(["barolo","barbaresco","chianti-classico"].includes(origin.id))expect(origin.boundary).toMatchObject({meaning:"appellation",license:"CC-BY-4.0",approx:false});
   else if(origin.id==="etna")expect(origin.boundary).toMatchObject({meaning:"appellation",approx:true,license:"not-specified"});
   else if(origin.country==="AT")expect(origin.boundary).toMatchObject({meaning:"appellation",approx:true,license:"CC-BY-4.0"});
   else if(origin.country==="PT" || origin.country==="AR")expect(origin.boundary).toMatchObject({meaning:"appellation"});
   else if(region?.boundary?.byOrigin && origin.country==="IT")expect(origin.boundary).toMatchObject({meaning:"appellation"});
   else if(origin.designation==="DO" || origin.designation==="GI")expect(origin.boundary).toMatchObject({meaning:"appellation",approx:false});
   else if(origin.designation==="g.U.")expect(origin.boundary).toMatchObject({meaning:"appellation",approx:["rheingau","franken","baden"].includes(origin.id)});
   else expect(origin.boundary).toBeNull();
   expect(['not_collected','partial','complete','none_registered']).toContain(origin.units_status);
   expect(origin.sources.length).toBeGreaterThan(0);
   for(const source of origin.sources) {
    expect(source.url).toMatch(/^https:\/\//);expect(source.accessed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(['official','secondary']).toContain(source.type);
   }
  }
 });
 it('keeps expert notes separate from official definitions and omits them without commentary',()=>{
  const origins=ORIGIN_CATALOG.origins.filter(o=>o.region_id==='galicia');
  expect(origins).toHaveLength(5);
  const units=ORIGIN_CATALOG.units.filter(u=>u.kind==='Subzona');
  expect(units).toHaveLength(10);
  for (const item of [...origins,...units]) {
   if('origin_id' in item && item.origin_id==='ribeira-sacra') {
    expect(item.expert_note).toBeUndefined();
    continue;
   }
   expect(item.sources[0].type).toBe('official');
   expect(item.expert_note).toMatchObject({
    summary_ko:expect.stringMatching(/[가-힣]/), summary_en:expect.stringMatching(/[A-Za-z]/), summary_ja:expect.stringMatching(/[ぁ-ん]/),
    sources:[{url:'https://b2w.wine',type:'secondary'}],
   });
  }
  expect(euOriginScheme({country:'ES',designation:'DO'})).toBe('DOP / PDO');
  expect(euOriginScheme({country:'PT',designation:'IGP'})).toBe('IGP / PGI');
  expect(euOriginScheme({country:'CL',designation:'DO'})).toBeNull();
  expect(euOriginScheme({country:'AR',designation:'IG'})).toBeNull();
 });
 it('renders commentary in both panels only where it is sourced',()=>{
  const noop=()=>{};
  const shell={wines:null,collapsed:false,onToggle:noop,onClose:noop};
  const originPanel=(id:string)=>renderToStaticMarkup(createElement(OriginPanel,{...shell,origin:ORIGINS[id],onPickUnit:noop}));
  const unitPanel=(id:string)=>renderToStaticMarkup(createElement(OriginUnitPanel,{...shell,unit:ORIGIN_CATALOG.units.find(u=>u.id===id)!,onOrigin:noop}));
  expect(originPanel('rias-baixas')).toContain('parral');
  expect(unitPanel('rias-baixas-val-do-salnes')).toContain('xabre');
  expect(unitPanel('ribeira-sacra-amandi')).not.toContain('expert-note');
  expect(originPanel('barolo')).not.toContain('expert-note');
 });
 it('supports IGT without treating it as PDO or a vineyard rank',()=>{
  expect(euOriginScheme({country:'IT',designation:'DOCG'})).toBe('DOP / PDO');
  expect(euOriginScheme({country:'IT',designation:'DOC'})).toBe('DOP / PDO');
  expect(euOriginScheme({country:'IT',designation:'IGT'})).toBe('IGP / PGI');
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
  expect(context.layers.map(l=>l.type)).toEqual(['fill','symbol']);
  expect(context.layers[0].paint).toMatchObject({'fill-color':'#708ca0','fill-opacity':['interpolate',['linear'],['zoom'],8,0.2,8.5,0]});
  expect(context.layers.every(l=>l.maxzoom===8.5)).toBe(true);
  const rows=visibleLegendRows({layers:['italy-context-fill'],avaRegions:[]},'satellite',{});
  expect(rows).toHaveLength(1);expect(rows[0].name).toBe('행정 참고 경계');
  expect(rows[0].note).toContain('DOC·DOCG 경계나 밭 경계가 아닙니다');
 });
});
