import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18093';
const browser=await launch(),p=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];p.on('pageerror',e=>errors.push(e.message));
try {
 await p.goto(base+'/?debug&lang=ko');
 await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 for(const q of ['Aubert','오베르']) {
  const {results}=await (await p.request.get(base+'/api/search?q='+encodeURIComponent(q)+'&limit=30')).json();
  assert.equal(results.filter(r=>r.type==='vineyard').length,10);
  assert.ok(results.filter(r=>r.type==='vineyard' && !['named-hudson','named-larry-hyde-sons'].includes(r.id)).every(r=>!r.bbox),'no invented Aubert locations');
  assert.ok(results.find(r=>r.id==='named-hudson')?.bbox,'Hudson has a producer-published vineyard boundary');
  assert.ok(results.find(r=>r.id==='named-larry-hyde-sons')?.bbox,'Larry Hyde & Sons has a reviewed county-named registration, not a winery address');
 }
 const search=p.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'});
 const before=await p.evaluate(()=>({center:window.__map.getCenter().toArray(),imagery:!!window.__map.getSource('world-imagery')}));
 await search.fill('Sugar Shack');
 await p.getByRole('option',{name:/^Sugar Shack 포도밭/}).click();
 const panel=p.getByLabel('포도밭 구역 정보');
 await panel.getByRole('heading',{name:'Sugar Shack',exact:true}).waitFor();
 assert.ok((await panel.innerText()).includes('위치·경계는 아직 확인하지 못했습니다'));
 assert.equal(await panel.getByRole('button',{name:'⌖ 확대'}).count(),0);
 assert.deepEqual(await p.evaluate(()=>({center:window.__map.getCenter().toArray(),imagery:!!window.__map.getSource('world-imagery')})),before);
 await p.screenshot({path:'.tmp/shots/named-vineyard-unlocated.png'});
 await p.getByRole('button',{name:'English',exact:true}).click();
 assert.doesNotMatch(await p.getByLabel('Vineyard area details').innerText(),/[가-힣]/);
 await p.getByRole('button',{name:'한국어',exact:true}).click();
 await search.fill('Shea');
 const option=p.getByRole('option',{name:/^Shea Vineyard 포도밭/});
 await option.waitFor();assert.equal(await option.count(),1);
 await option.click();
 await panel.getByRole('heading',{name:'Shea Vineyard',exact:true}).waitFor();
 await panel.getByRole('button',{name:'⌖ 확대'}).waitFor();
 await p.waitForFunction(()=>window.__map.isStyleLoaded()&&!window.__map.isMoving());
 const {results}=await (await p.request.get(base+'/api/search?q=Shea')).json();
 const shea=results.find(r=>r.type==='vineyard');
 assert.equal(shea.vineyards.length,2);
 assert.deepEqual(await p.evaluate(()=>window.__map.getFilter('vineyard-pick')),['all',['!=',['geometry-type'],'Point'],['any',['in',['get','id'],['literal',shea.vineyards]],['in',['coalesce',['get','catalog_id'],''],['literal',shea.vineyards]]]]);
 await p.screenshot({path:'.tmp/shots/named-vineyard-mapped.png'});
 for(const region of ['napa','willamette']) {
  const data=await (await p.request.get(base+'/api/us-vineyards/'+region)).json();
  const labels=data.features.filter(f=>f.geometry.type==='Point');
  assert.equal(labels.length,new Set(labels.map(f=>f.properties.catalog_name||f.properties.name)).size);
  assert.ok(!labels.some(f=>(f.properties.catalog_name||f.properties.name).endsWith(' AVA')));
  if(region==='napa')assert.ok(labels.length>=12);
 }
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);
 console.log('PASS: Aubert 10 names in KO/EN, Hudson sourced boundary and Hyde county registration, eight unlocated names, Shea deduplicated + mapped/highlighted, no AVA-as-vineyard, responsive panel');
}finally {await browser.close();}
