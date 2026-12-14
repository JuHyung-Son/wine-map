import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
if(new URL(base).hostname!=='127.0.0.1')throw Error('Local only');
const browser=await launch();
try {
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:900},deviceScaleFactor:mobile?2:1,hasTouch:mobile});
  await page.goto(base+'/?debug&lang=ko');
  await page.waitForFunction(()=>window.__map?.loaded(),null,{timeout:60000});
  const position=await page.evaluate(()=>window.__map.getCenter().toArray());
  await page.evaluate(position=>localStorage.setItem('winegis.annotations.v1',JSON.stringify([{id:'export-test',title:'',memo:'',position}])),position);
  await page.reload();
  await page.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded(),null,{timeout:60000});
  await page.locator('.annotation-marker').waitFor();
  const point=await page.evaluate(()=>{
   const m=document.querySelector('.annotation-marker svg').getBoundingClientRect(),c=window.__map.getCanvas(),b=c.getBoundingClientRect();
   return {x:(m.left-b.left+16)*c.width/b.width,y:(m.top-b.top+25)*c.height/b.height};
  });
  if(mobile) await page.locator('.creation-toggle').click();
  await page.locator('.export-ctrl button').click();
  await page.locator('.export-preview canvas').waitFor({timeout:30000});
  const pixel=await page.locator('.export-preview canvas').evaluate((c,p)=>Array.from(c.getContext('2d').getImageData(Math.round(p.x),Math.round(p.y),1,1).data),point);
  assert.deepEqual(pixel,[189,51,72,255],'marker is painted at actual screen location at device scale');
  await page.locator('[data-ratio="1"]').click();
  await page.evaluate(()=>{
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async items=>{
    const blob=await items[0].getType('image/png');
    window.copiedImage=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(blob)});
   }}});
  });
  await page.getByRole('button',{name:'이미지 복사',exact:true}).click();
  await page.getByRole('status').filter({hasText:'이미지를 복사했습니다'}).waitFor();
  assert.equal(await page.evaluate(()=>window.copiedImage),await page.locator('.export-preview canvas').evaluate(c=>c.toDataURL()),'copied PNG equals cropped preview');
  await page.evaluate(()=>{navigator.clipboard.write=async()=>{throw new DOMException('Denied','NotAllowedError')}});
  await page.getByRole('button',{name:'이미지 복사',exact:true}).click();
  await page.getByRole('alert').filter({hasText:'이미지를 복사하지 못했습니다'}).waitFor();
  await page.screenshot({path:'.tmp/shots/export-markers-'+(mobile?'mobile':'desktop')+'.png'});
  await page.close();console.log('PASS markers, crop, PNG clipboard and permission error',mobile?'mobile':'desktop');
 }
}finally{await browser.close()}
