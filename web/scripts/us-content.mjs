import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18093';
const b=await launch(), p=await b.newPage({viewport:{width:1440,height:1000}});
const errors=[];p.on('pageerror',e=>errors.push(e.message));
try {
 for(const [id,n] of [['named-durell-vineyard',1],['named-roserock-vineyard',4],['named-fay-vineyard',1]]) {
  const r=await p.request.get(base+'/api/wines?place=vineyard:'+id);assert.equal(r.status(),200);
  const data=await r.json();assert.equal(data.wines.length,n);
  for(const w of data.wines) {const detail=await (await p.request.get(base+'/api/wine/'+w.id)).json();assert.ok(detail.wine.vineyards.some(v=>v.id===id));assert.ok(detail.wine.source_url);}
 }
 const ava=await (await p.request.get(base+'/api/wines?place=ava:ava-9-202')).json();assert.equal(ava.wines.length,9);
 await p.goto(base+'/?debug&lang=ko');
 await p.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'}).fill('Durell');
 await p.getByRole('option',{name:/^Durell Vineyard 포도밭/}).click();
 await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 const originalImagery=await p.evaluate(()=>!!window.__map.getSource('world-imagery'));
 const panel=p.getByLabel('포도밭 구역 정보');
 await panel.getByRole('heading',{name:'Durell Vineyard',exact:true}).waitFor();
 await panel.getByRole('button',{name:'Durell Vineyard Chardonnay',exact:true}).waitFor();
 assert.match(await panel.innerText(),/포도 품종/);
 assert.equal(await panel.getByRole('button',{name:'⌖ 확대'}).count(),0);
 await panel.getByRole('button',{name:'Durell Vineyard Chardonnay',exact:true}).click();
 const wine=p.getByLabel('뀌베 정보');await wine.getByRole('heading',{name:'Durell Vineyard Chardonnay',exact:true}).waitFor();
 await wine.getByRole('button',{name:'Durell Vineyard',exact:true}).click();
 await panel.getByRole('heading',{name:'Durell Vineyard',exact:true}).waitFor();
 assert.equal(await p.evaluate(()=>!!window.__map.getSource('world-imagery')),originalImagery,'unlocated wine must not switch geographic basemap');
 await p.getByRole('button',{name:'English',exact:true}).click();
 assert.doesNotMatch(await p.getByLabel('Vineyard area details').innerText(),/[가-힣]/);
 await p.screenshot({path:'.tmp/shots/us-content-en.png'});
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await p.screenshot({path:'.tmp/shots/us-content-mobile.png'});
 await p.setViewportSize({width:1440,height:1000});
 await p.reload();await p.getByRole('button',{name:'English',exact:true}).waitFor();
 assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');
 assert.deepEqual(errors,[]);console.log('PASS: US wine/vineyard/AVA joins, detail round trip, facts, unlocated guard, EN, mobile, refresh');
}finally{await b.close();}
