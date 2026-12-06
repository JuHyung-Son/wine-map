import {expect,it} from 'vitest';
import {compose,EMPTY_FC,EMPTY_PICK,type Overlays} from './style';
import {DEFAULT_LAYERS} from './extraLayers';
import {REGIONS} from '../regions';

it('sends every same-origin tile source through the retry protocol and leaves other hosts alone',()=>{
 const o:Overlays={origin:'https://winegis.com',selected:null,terrain:true,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC,config:REGIONS.burgundy};
 const style=compose({version:8,sources:{},layers:[]},'satellite',o);
 const tiled=Object.entries(style.sources).flatMap(([id,s])=>'tiles' in s&&s.tiles?s.tiles.map(t=>[id,t] as const):[]);
 expect(tiled.length).toBeGreaterThan(5);
 const ids=tiled.map(([id])=>id);
 for(const id of ['world-imagery','climats','terrain'])expect(ids).toContain(id);
 for(const [id,t] of tiled)expect(t.startsWith('ignretry://winegis.com/')||!t.startsWith('https://winegis.com')&&!t.startsWith('/'),`${id}: ${t}`).toBe(true);
});
