import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {REGIONS} from './regions';
import {regionBoundaries} from './map/regionBoundaryLayers';
import {RegionInfoPanel} from './components/RegionInfoPanel';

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
