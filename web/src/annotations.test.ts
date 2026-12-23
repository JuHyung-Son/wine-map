import {expect,it} from 'vitest';
import {readAnnotations} from './annotations';
import {readScene,sceneURL,type Scene} from './scenes';
import {DEFAULT_LAYERS} from './map/extraLayers';
import {analyticsLocation} from './analytics';
const pin={id:'one',title:'<script>Not markup</script>',memo:'Private note',position:[-122.4,38.4] as [number,number]};
it('validates pins and rejects duplicate IDs, bad coordinates and excessive text',()=>{
 expect(readAnnotations([pin])).toEqual([pin]);
 for(const value of [null,[pin,pin],[{...pin,position:[NaN,0]}],[{...pin,memo:'x'.repeat(2001)}],[{...pin,position:[181,0]}],Array(51).fill(pin)]) expect(readAnnotations(value)).toBeNull();
});
it('includes notes in immutable scene serialization and rejects malformed notes',()=>{
 const scene:Scene={camera:{center:[-122.4,38.4],zoom:12,bearing:0,pitch:0},region:'burgundy',basemap:"atlas",analysis:'none',layers:DEFAULT_LAYERS,terrain:false,lang:'ko',annotations:[pin]};
 const query=new URL(sceneURL('https://winegis.com',scene)).search;
 pin.memo='changed later';
 expect(readScene(query)?.annotations?.[0].memo).toBe('Private note');
 const url=new URL(sceneURL('https://winegis.com',{...scene,annotations:[{...pin,title:'x'.repeat(81)}]}));
 expect(readScene(url.search)).toBeNull();
 expect(analyticsLocation('https://winegis.com/s/secret123?lang=ko')).toBe('https://winegis.com/s/shared?lang=ko');
});
it('provides both catalogs for annotation and share UI',async()=>{
 const en=(await import('./locales/en.json')).default as Record<string,string>;
 const ko=(await import('./locales/ko.json')).default as Record<string,string>;
 const files=import.meta.glob('./{components/Annotations,components/Scenes,main}.tsx',{eager:true,query:'?raw',import:'default'});
 for(const file of Object.values(files)) for(const m of String(file).matchAll(/translate\(['"]([^'"]*)['"]\)/g)) {
  expect(en[m[1]],m[1]).toBeTruthy();expect(ko[m[1]],m[1]).toBeTruthy();
 }
});

it('round trips the maximum annotation count and escaped note length',()=>{
 const scene:Scene={camera:{center:[0,0],zoom:12,bearing:0,pitch:0},region:'burgundy',basemap:"atlas",analysis:'none',layers:DEFAULT_LAYERS,terrain:false,lang:'ko',annotations:Array.from({length:50},(_,i)=>({id:String(i),title:'메모',memo:'\u0001'.repeat(2000),position:[0,0]}))};
 expect(readScene(new URL(sceneURL('https://winegis.com',scene)).search)).toEqual(scene);
});

it('accepts markers without a title or memo',()=>{expect(readAnnotations([{id:'bare',title:'',memo:'',position:[0,0]}])).toEqual([{id:'bare',title:'',memo:'',position:[0,0]}]);});
