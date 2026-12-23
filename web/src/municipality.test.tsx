import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {REGIONS} from './regions';
import {regionBoundaries} from './map/regionBoundaryLayers';
import {RegionInfoPanel} from './components/RegionInfoPanel';
import {setLocale,translate} from './locale';

it('provides a selectable municipal polygon without changing its appearance',()=>{
 const {layers}=regionBoundaries([REGIONS.ribera],true);
 const hit=layers.find(l=>l.id==='ribera-municipal-boundary-hit');
 expect(hit).toMatchObject({type:'fill',minzoom:11,paint:{'fill-opacity':0}});
 expect(regionBoundaries([REGIONS.ribera],false).layers.find(l=>l.id===hit?.id)?.layout).toMatchObject({visibility:'none'});
});
it('shows only the clicked municipality and its registered population units',()=>{
 const html=renderToStaticMarkup(<RegionInfoPanel config={REGIONS.ribera} municipality="Aranda de Duero" collapsed={false} onClose={()=>{}} onToggle={()=>{}}/>);
 expect(html).toContain('Aranda de Duero');
 expect(html).toContain('SINOVAS');
 expect(html).not.toContain('ANGUIX');
 expect(html).not.toContain('Crianza');
 expect(html).toContain(REGIONS.ribera.municipalBoundary!.sourceUrl);
});
it('says Rioja municipio boundaries are drawn, while Ribera keeps the not-yet-mapped note',()=>{
 const pending='규정에 기재된 지명입니다. 개별 구역 경계는 아직 없으며 품질 등급을 뜻하지 않습니다.';
 for(const lang of ['fr','it','es','en','ja','ko'] as const){
  setLocale(lang,false);
  const rioja=renderToStaticMarkup(<RegionInfoPanel config={REGIONS.rioja} municipality="Ábalos" collapsed={false} onClose={()=>{}} onToggle={()=>{}}/>);
  expect(rioja).toContain(translate(REGIONS.rioja.originUnitsNote!).slice(0,20));
  expect(rioja).not.toContain(translate(pending));
  expect(translate(REGIONS.rioja.originUnitsNote!)).toContain('municipio');
  if(lang!=='ko') expect(translate(REGIONS.rioja.originUnitsNote!)).not.toBe(REGIONS.rioja.originUnitsNote);
  const ribera=renderToStaticMarkup(<RegionInfoPanel config={REGIONS.ribera} municipality="Aranda de Duero" collapsed={false} onClose={()=>{}} onToggle={()=>{}}/>);
  expect(ribera).toContain(translate(pending));
 }
 setLocale('ko',false);
});
