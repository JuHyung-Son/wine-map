// Current editor contract: local draft, direct entry, explicit apply, instant selection.
import {launch} from './browser.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const b=await launch(),base=process.argv[2]??'http://127.0.0.1:8090';
mkdirSync('.tmp/shots/filming',{recursive:true});
try {
 for(const mobile of [false,true]) {
  const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1400,height:940}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/?debug&lang='+ (mobile?'en':'ko'));
  await p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded(),null,{timeout:60000});
  const original=await p.evaluate(()=>({camera:[...window.__map.getCenter().toArray(),window.__map.getZoom(),window.__map.getPitch()],saved:localStorage.getItem('winegis.scenes.v1')}));
  if(mobile) await p.locator('.creation-toggle').click();
  await p.locator('.film-ctrl button').click();
  await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
  assert.equal(await p.locator('.film-scene-pick').count(),1);
  assert.equal(await p.getByRole('checkbox',{name:mobile?'Show credits':'출처 표시',exact:true}).isChecked(),false);
  await p.getByRole('button',{name:'3D',exact:true}).click();
  await p.locator('.film-play').click();
  await p.locator('.film-message').filter({hasText:mobile?'Apply the current':'먼저 현재 구도로 반영'}).waitFor();
  assert.notEqual(await p.locator('.filming-ui').getAttribute('data-status'),'playing');
  await p.locator('.film-export').click();
  assert.equal(await p.evaluate(()=>window.__map.getPitch()),60);
  assert.equal(await p.getByRole('button',{name:mobile?'Cancel recording':'영상 생성 취소',exact:true}).count(),0);
  await p.locator('.film-dirty button').click();
  await p.getByRole('button',{name:mobile?'Current view':'현재 화면',exact:true}).click();
  const crop=await p.locator('.film-crop').boundingBox(),map=await p.locator('.maplibregl-canvas').boundingBox();
  assert.ok(Math.abs(crop.width-map.width)<1&&Math.abs(crop.height-map.height)<1);
  await p.locator('.film-strip-actions button').first().click();
  await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
  await p.getByRole('spinbutton',{name:mobile?'Transition time':'장면 전환 시간',exact:true}).fill('0');
  await p.locator('.film-scene-pick').first().click();
  await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
  assert.equal(await p.evaluate(()=>window.__map.isMoving()),false);
  await p.locator('.film-play').click();
  await p.waitForSelector('.filming-ui[data-status=playing]');
  await p.getByRole('button',{name:mobile?'Next scene':'다음 장면',exact:true}).click();
  await p.waitForSelector('.filming-ui[data-status=ended]',{timeout:30000});
  assert.equal(Number(await p.locator('progress').getAttribute('value')),10);
  await p.locator('.film-topbar > button').click();
  await p.locator('dialog[open]').waitFor();
  await p.mouse.click(5,150);
  assert.equal(await p.locator('dialog[open]').count(),0,'backdrop cancels exit');
  assert.equal(await p.locator('.filming-ui').count(),1);
  await p.screenshot({path:'.tmp/shots/filming/current-'+(mobile?'mobile-en':'desktop-ko')+'.png'});
  await p.locator('.film-topbar > button').click();
  await p.getByRole('button',{name:mobile?'Exit':'종료',exact:true}).click();
  await p.locator('.filming-ui').waitFor({state:'detached',timeout:60000});
  const restored=await p.evaluate(()=>({camera:[...window.__map.getCenter().toArray(),window.__map.getZoom(),window.__map.getPitch()],saved:localStorage.getItem('winegis.scenes.v1')}));
  assert.equal(restored.saved,original.saved,'editor never mutates saved library');
  original.camera.forEach((v,i)=>assert.ok(Math.abs(v-restored.camera[i])<.001));
  assert.deepEqual(errors,[]);await p.close();
  console.log('PASS direct entry, apply guard, screen crop, instant selection, skip progress, backdrop, restore',mobile);
 }
} finally {await b.close();}
