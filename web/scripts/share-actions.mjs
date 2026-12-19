// CHROME=... node web/scripts/share-actions.mjs http://127.0.0.1:8090
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launch } from './browser.mjs';

const base = process.argv[2];
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await launch();
const idle = page => page.waitForFunction(() => window.__map?.loaded() &&
  window.__map.areTilesLoaded() && !window.__map.isMoving(), null, {timeout:60000});
try {
  for (const [lang, save, copy] of [['en','Save image','Copy view link'], ['ko','이미지 저장','현재 화면 링크 복사'], ['ja','画像を保存','表示リンクをコピー']]) {
    const mobile = lang === 'ja';
    const page = await browser.newPage(mobile ? {viewport:{width:390,height:844}, hasTouch:true, userAgent:'iPhone', deviceScaleFactor:2} : {});
    const posts = [];
    page.on('pageerror', error => console.error(error.message));
    await page.route('**/api/shares', route => {
      posts.push(route.request().postDataJSON());
      if (posts.length === 2) return route.fulfill({status:503});
      if (posts.length === 3) return route.abort();
      return route.fulfill({json:{id:'Abcd1234Abcd1234'}});
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async url => {
        if (window.denyCopy) throw Error();
        window.copied = url;
      }}});
      navigator.canShare = () => true;
      navigator.share = async ({files}) => { window.sharedType = files[0].type; };
    });
    const click = async name => {
      if (mobile) await page.locator('.creation-toggle').click();
      await page.locator('#creation-actions').getByRole('button',{name, exact:true}).click();
    };
    await page.goto(base + '/?debug&lang=' + lang);
    await idle(page);
    if (lang === 'en') {
      await page.locator('input[type=search]').fill('romanee conti');
      await page.locator('#search-results button').first().click();
      await idle(page);
    }
    await page.evaluate(() => window.__map.jumpTo({zoom:14,bearing:17,pitch:35}));
    await idle(page);
    if (lang === 'en') {
      const summary = page.locator('.compact-legend:not([open]) > summary');
      if (await summary.isVisible()) await summary.click();
      await page.locator('.legend-chip').first().click();
    }
    await click(copy);
    await page.waitForFunction(() => window.copied);
    const short = base + '/s/Abcd1234Abcd1234';
    assert.equal(await page.evaluate(() => window.copied), short);
    assert.equal(posts.length,1);
    const url = new URL(posts[0].query,base);
    assert.equal(url.origin,base);
    assert.equal(url.searchParams.get('lang'),lang);
    assert.equal(url.searchParams.get('view').split(',').slice(2).join(','),'14,17,35');
    if (lang === 'en') assert.ok(url.searchParams.get('id'));
    const scene = JSON.parse(url.searchParams.get('scene'));
    assert.equal(scene.annotations, undefined);
    if (lang === 'en') assert.equal(scene.legend.hidden.length,1);
    else assert.equal(scene.legend,undefined);
    for (const failure of ['server', 'network']) {
      await page.evaluate(() => {window.copied = null;});
      await click(copy);
      await page.waitForFunction(() => window.copied);
      assert.equal(await page.evaluate(() => window.copied), url.href, failure);
    }
    assert.equal(posts.length,3);
    await page.evaluate(() => {window.denyCopy = true;});
    await click(copy);
    const manual = page.locator('.share-notice input[readonly]');
    assert.equal(await manual.inputValue(), short);
    await page.locator('.share-notice > button').click();
    if (mobile) {
      await click(save);
      await page.locator('.share-notice .media-save button').click();
      await page.waitForFunction(() => window.sharedType === 'image/png');
    } else {
      const [download] = await Promise.all([page.waitForEvent('download'), click(save)]);
      assert.match(download.suggestedFilename(), lang === 'en' ? /^winegis-burgundy-.+\.png$/ : /^winegis-burgundy\.png$/);
      const png = await readFile(await download.path());
      assert.equal(png.subarray(1,4).toString(),'PNG');
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],await page.evaluate(() => {
        const canvas = window.__map.getCanvas();
        return [canvas.width,canvas.height];
      }));
    }
    if (lang === 'en') {
      url.searchParams.set('debug','');
      await page.goto(url.href);
      await idle(page);
      await page.locator('.legend-chip[aria-pressed="false"]').first().waitFor({state:'attached'});
      await page.goto(base + '/?debug&lang=en');
      await idle(page);
    }
    await page.evaluate(() => localStorage.setItem('winegis.annotations.v1',JSON.stringify([
      {id:'test',title:'pin',memo:'private',position:[4.95,47.18]},
    ])));
    await page.reload();
    await idle(page);
    assert.equal(posts.length,4);
    posts.length = 0;
    await click(copy);
    await page.locator('.scene-dialog[open]').waitFor();
    assert.equal(posts.length,0);
    await page.locator('.scene-actions button').first().click();
    await page.waitForFunction(() => window.copied);
    assert.equal(await page.evaluate(() => window.copied),base + '/s/Abcd1234Abcd1234');
    assert.equal(posts.length,1);
    assert.equal(JSON.parse(new URLSearchParams(posts[0].query).get('scene')).annotations[0].memo,'private');
    console.log(lang, 'OK');
    await page.close();
  }
} finally { await browser.close(); }
