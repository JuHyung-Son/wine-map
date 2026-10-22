import {expect,it} from 'vitest';
import {REGIONS} from '../regions';
import {overlaySources,EMPTY_FC,EMPTY_PICK} from './style';
import {DEFAULT_LAYERS} from './extraLayers';
it('uses real Ribera DEM without enabling unsupported analysis',()=>{
 expect(REGIONS.ribera.terrain).toEqual({view3d:true,dem:true,analysis:false,profile:false});
 const sources=overlaySources({config:REGIONS.ribera,origin:'http://localhost',selected:null,terrain:true,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC});
 expect(sources.terrain).toMatchObject({type:'raster-dem',encoding:'terrarium',maxzoom:15,tileSize:256,bounds:[-4.6,41.3,-2.9,42],tiles:['http://localhost/ign/maps/ribera-terrain/{z}/{x}/{y}']});
 expect(sources.hillshade).toEqual(sources.terrain);
 if(sources.terrain.type!=='raster-dem')throw Error('missing DEM');
 expect(sources.terrain.attribution).toContain('Copernicus');
});
