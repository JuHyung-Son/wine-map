// Regression: duplicate village areas, independent Chablis climats, and an AOC without a boundary.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { launch } from "./browser.mjs";
const base = process.argv[2] ?? "http://127.0.0.1:18094";
const out = process.argv[3] ?? ".tmp/shots/region-data-fixes";
mkdirSync(out, {recursive:true});
const browser = await launch();
try {
  for (const [lang,viewport] of [["ko",{width:1440,height:1000}],["en",{width:390,height:844}]]) {
    const page = await browser.newPage({viewport});
    const errors=[];page.on("pageerror", e=>errors.push(e.message));
    await page.goto(`${base}/?debug&lang=${lang}`);
    await page.waitForFunction(()=>!!window.__map,null,{timeout:60000});
    const index=await page.evaluate(async()=>{const r=await fetch('/api/climats');if(!r.ok)throw Error('index');return r.json();});
    const all=index.entries;
    for (const id of ["auxey-duresses","chorey-les-beaune","ladoix","maranges","saint-aubin","santenay","savigny-les-beaune"]) {
      const e=all.find(x=>x.id===id);assert(e && e.elev_max>0 && e.area_ha>0,id);
    }
    assert.equal(all.find(e=>e.id==='saint-aubin').area_ha,239);
    const vaulorent=all.find(e=>e.id==='chablis-premier-cru-vaulorent');assert(vaulorent?.approx);
    const settle=()=>page.waitForFunction(()=>{const m=window.__map;return m.loaded()&&m.areTilesLoaded()&&!m.isMoving();},null,{timeout:60000});
    // Visible without selection, while the Burgundy navigation remains selected.
    await page.evaluate(e=>window.__map.jumpTo({center:e.center,zoom:15}),vaulorent);
    await settle();
    await page.waitForFunction(id=>window.__map.queryRenderedFeatures().some(f=>f.source==='climats' && f.sourceLayer==='label' && f.properties.id===id),'chablis-premier-cru-vaulorent',{timeout:30000});
    await page.fill('input[type="search"]','Vaulorent');
    const result=page.locator('#search-results .r-name').filter({hasText:/^Vaulorent/});
    await result.waitFor({state:'visible'}); await result.click();
    await page.waitForSelector('.place h2:text-is("Vaulorent")');await settle();
    await page.screenshot({path:`${out}/${lang}-vaulorent.png`});
    await page.locator('.place-close').click();
    await page.fill('input[type="search"]','Sainte-Foy');
    await page.waitForFunction(()=>document.querySelector('#search-results')?.textContent.includes('Sainte-Foy')); 
    await page.keyboard.press('Enter');
    await page.waitForSelector('.place h2:text-is("Sainte-Foy Côtes de Bordeaux")');
    const panel=page.locator('.place');const body=await panel.innerText();
    assert(body.includes(lang==='ko'?'경계를 임의로 그리지 않습니다':'boundaries'),body);
    assert.equal(await panel.locator('.actions .action').count(),0,'no fake zoom');
    assert(!/\b0 ha\b/.test(body));
    assert.equal(await panel.locator('a[href*="inao.gouv.fr/produit/cotes-de-bordeaux-sainte-foy"]').count(),1);
    await page.screenshot({path:`${out}/${lang}-sainte-foy.png`});
    await page.goto(`${base}/?debug&lang=${lang}&kind=bx&id=bx-cotes-de-bordeaux-sainte-foy`);
    await page.waitForSelector('.place h2:text-is("Sainte-Foy Côtes de Bordeaux")');
    await page.reload();await page.waitForFunction(()=>!!window.__map,null,{timeout:60000});
    await page.waitForSelector('.place h2:text-is("Sainte-Foy Côtes de Bordeaux")');
    assert.deepEqual(errors,[]);
    console.log(`${lang}: village statistics, unselected Vaulorent label, search/detail/close, cross-region AOC, no invented geometry, refresh passed`);
    await page.close();
  }
} finally { await browser.close(); }
