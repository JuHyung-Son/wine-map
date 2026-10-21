import {describe,it,expect} from 'vitest';
import {regionBoundaries,spainBasemap} from './regionBoundaryLayers';
import {REGION_LIST} from '../regions';
describe('shared region boundaries',()=>{
 it('keeps Ribera present independently of active region and respects grades toggle',()=>{
  const on=regionBoundaries(REGION_LIST,true),off=regionBoundaries(REGION_LIST,false);
  expect(on.sources['ribera-boundary']).toMatchObject({type:'geojson',data:'/data/ribera-boundary.geojson'});
  expect(on.layers).toHaveLength(6);
  expect(on.layers.find(l=>l.id==='ribera-municipal-boundary-hit')).toMatchObject({type:'fill',paint:{'fill-opacity':0}});
  expect(off.layers.every(l=>l.layout?.visibility==='none')).toBe(true);
 });
 it('uses Spanish coverage for both background choices',()=>{
  expect(spainBasemap('satellite').sources['spain-base']).toMatchObject({bounds:[-4.6,41.3,-2.9,42]});
  expect(JSON.stringify(spainBasemap('plan'))).toContain('/ign/maps/es-plan/');
 });
});

import {overviewSatellite,DETAIL_OPACITY} from './regionBoundaryLayers';
it('keeps continuous global imagery below zoom-gated regional detail',()=>{
 expect(overviewSatellite().sources['world-imagery']).not.toHaveProperty('bounds');
 expect(overviewSatellite().sources['world-imagery']).toMatchObject({type:'raster',maxzoom:11});
 expect(overviewSatellite().layers[0]).not.toHaveProperty('maxzoom');
 expect(spainBasemap('satellite').layers[0]).toMatchObject({minzoom:10,paint:{'raster-opacity':DETAIL_OPACITY}});
 expect(spainBasemap('plan').layers[0]).not.toHaveProperty('minzoom');
});
it('includes all 118 official units and separates aging from geography',()=>{
 const r=REGION_LIST.find(r=>r.id==='ribera')!;
 expect(r.originInfo?.units).toHaveLength(118);
 expect(r.originInfo?.aging.map(a=>a.name)).toEqual(['Crianza','Reserva','Gran Reserva','Roble / Barrica']);
 expect(r.boundary?.color).toBe('#b48aee');
});
