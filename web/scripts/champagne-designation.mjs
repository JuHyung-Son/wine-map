import assert from 'node:assert/strict';
import { launch } from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8207';
const specification = 'https://info.agriculture.gouv.fr/boagri/document_administratif-677d59b2-d392-4220-9fa3-e65dbc723244/telechargement';
const browser = await launch();
try {
 for (const [language, panelName, linkName, wineName] of [
  ['ko', '상파뉴 지역 정보', '공식 규정 원문', '와인 정보'],
  ['en', 'Champagne area details', 'Official specification', 'Wine information'],
  ['ja', 'シャンパーニュ地区の詳細', '公式仕様', 'ワイン情報'],
 ]) {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
   const page = await browser.newPage({ viewport });
   const errors = [];
   page.on('pageerror', e => errors.push(e.message));
   await page.goto(base + '/?debug&lang=' + language);
   await page.waitForFunction(() => !!window.__map?.getLayer('cp-commune'));
   const select = async (id, center) => {
    await page.evaluate(center => window.__map.jumpTo({center, zoom: 12, bearing: 0, pitch: 0}), center);
    const point = await page.waitForFunction(({ id, center }) => {
     const map = window.__map;
     const { x, y } = map.project(center);
     if (map.queryRenderedFeatures([x, y], {layers:['cp-commune']})[0]?.properties.id === id) return [x, y];
    }, { id, center });
    await page.mouse.click(...await point.jsonValue());
   };
   await select('51225', [3.956, 49.185]);
   const panel = page.getByLabel(panelName, { exact: true });
   await panel.getByRole('heading', { name: 'Premier Cru', exact: true }).waitFor();
   assert.match(await panel.getByRole('heading', { level: 2 }).innerText(), /^[EÉ]cueil$/i);
   assert.equal(await panel.getByRole('link', { name: linkName, exact: true }).getAttribute('href'), specification);
   await panel.getByRole('button', { name: 'Le Mont des Chrétiens Premier Cru', exact: true }).click();
   const wine = page.getByLabel(wineName, { exact: true });
   await wine.getByRole('heading', { name: 'Le Mont des Chrétiens Premier Cru', exact: true }).waitFor();
   assert.deepEqual(errors, []);
   await page.close();
  }
 }
 console.log('Champagne: sourced commune designation, unchanged original place name, wine link; KO/EN/JA × desktop/mobile');
} finally {
 await browser.close();
}
