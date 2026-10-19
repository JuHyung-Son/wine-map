import {launch} from './browser.mjs';
import assert from 'node:assert/strict';
const b=await launch();
try {
 const p=await b.newPage({viewport:{width:1400,height:940}});
 await p.goto((process.argv[2]??'http://127.0.0.1:8090')+'/?lang=ko&debug');
 await p.waitForFunction(()=>window.__map?.loaded(),null,{timeout:60000});
 await p.locator('.film-ctrl button').click();
 const ready=()=>p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
 await ready();
 const set=async(name,value)=>{const input=p.getByRole('spinbutton',{name,exact:true});await input.fill(value);await input.press('Tab');assert.equal(await input.inputValue(),value);};
 await set('장면 유지 시간','0.5');
 await p.locator('.film-strip-actions button').first().click();await ready();
 await set('장면 유지 시간','0.25');
 await set('장면 전환 시간','1.25');
 await p.locator('.film-scene-pick').first().click();await ready();
 assert.equal(await p.getByRole('spinbutton',{name:'장면 유지 시간'}).inputValue(),'0.5');
 await p.locator('.film-play').click();
 await p.waitForSelector('.filming-ui[data-status=ended]',{timeout:30000});
 assert.equal(await p.locator('.film-progress').innerText(),'2s / 2s');
 assert.equal(await p.getByRole('spinbutton',{name:'장면 유지 시간'}).inputValue(),'0.25');
 assert.equal(await p.getByRole('spinbutton',{name:'장면 전환 시간'}).inputValue(),'1.25');
 await p.screenshot({path:'.tmp/shots/filming/decimal-seconds.png'});
 console.log('PASS decimal input, scene retention, playback and fractional timeline');
} finally {await b.close();}
