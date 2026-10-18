import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const b=await launch(),p=await b.newPage({viewport:{width:1440,height:1000}});
const base=process.argv[2]??'http://127.0.0.1:8092';
try{
 await p.goto(base+'/?debug&lang=ko');
 await p.waitForFunction(()=>!!window.__map);
 await p.waitForFunction(async()=>window.__map.isStyleLoaded()&&(await window.__map.getSource('cp-communes').getData()).features.length===308);
 assert.ok(await p.evaluate(()=>!!window.__map.getLayer('ortho')));
 // Leave Burgundy selected and navigate geographically to Champagne.
 await p.evaluate(()=>window.__map.jumpTo({center:[4.05,49.03],zoom:14}));
 await p.waitForFunction(async()=>window.__map.isSourceLoaded('cp-parcels')&&(await window.__map.getSource('cp-parcels').getData()).features.length>0);
 assert.equal(await p.getByRole('radio',{name:'부르고뉴',exact:true}).getAttribute('aria-checked'),'true');
 const labels=await p.evaluate(async()=>(await window.__map.getSource('cp-communes').getData()).features.map(f=>f.properties.label));
 assert.doesNotMatch(labels.join(' '),/[가-힣]/);
 assert.equal(await p.evaluate(()=>window.__map.getPaintProperty('ortho','raster-saturation')??0),0);
 await p.getByRole('radio',{name:'상파뉴',exact:true}).click();
 assert.ok(await p.evaluate(()=>!!window.__map.getLayer('ortho')));
 await p.getByRole('button',{name:'레이어',exact:true}).click();
 await p.getByRole('radio',{name:'지도',exact:true}).click();
 await p.waitForFunction(()=>window.__map.isStyleLoaded()&&!window.__map.getLayer('ortho'));
 await p.getByRole('button',{name:'레이어',exact:true}).click();
 await p.getByRole('radio',{name:'보르도',exact:true}).click();
 assert.equal(await p.evaluate(()=>!!window.__map.getLayer('ortho')),false);
 await p.reload();
 await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 assert.equal(await p.evaluate(()=>!!window.__map.getLayer('ortho')),false);
 await p.getByRole('radio',{name:'상파뉴',exact:true}).click();
 await p.waitForFunction(()=>!window.__map.isMoving());
 await p.screenshot({path:'.tmp/shots/champagne-consistency.png'});
 console.log('PASS: global overlays and viewport parcels, original-language communes, unchanged basemap across regions and reload');
}finally{await b.close();}
