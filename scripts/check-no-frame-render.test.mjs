import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

const check = join(import.meta.dirname, 'check-no-frame-render.mjs');

function run(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'no-frame-render-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'web');
  mkdirSync(cwd);
  for (const [file, text] of Object.entries(files)) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['add', '-f', '.'], { cwd: root });
  return spawnSync(process.execPath, [check], { cwd, encoding: 'utf8' });
}

const blocked = {
  'web/scripts/media-api': '',
  'web/scripts/media-api/new.mjs': '',
  'tools/pipe.sh': 'ffmpeg -f image2pipe -i - out.mp4',
  'docs/guide.md': '이전 버전 사용을 금지한다.\nPOST /v1/renders',
  '.github/workflows/video.yml': 'MEDIA_CAMERA_DEBUG: 1',
  'web/scripts/render.mjs': 'for (let f = 0; f < frameCount; f++) await page.screenshot()',
  'frames.js': 'for (let i = 0; i < 120; i++) await p.screenshot({path: "frames/" + i + ".png"})',
  'numbered.js': 'for (let i = 0; i < 120; i++) await p.screenshot({path: "frame-" + i + ".png"})',
  'buffer.js': 'for (const t of times) { const frame = await page.screenshot(); save(frame) }',
  'encode.js': 'while (more) encoder.write(await tab.screenshot())',
  'cdp.js': 'for (const t of times) await client.send("Page.captureScreenshot")',
  'video.py': 'for i in range(90):\n    ffmpeg.stdin.write(page.screenshot())',
  'canvas.js': 'setInterval(() => frames.push(canvas.toDataURL()), 1000 / 30)',
  'video.js': 'for (let i = 0; i < 300; i++) video.addFrame(await page.screenshot())',
  'tick.js': 'async function tick() { encoder.write(await tab.screenshot()); requestAnimationFrame(tick) }',
  'batch.js': 'Array.from({length: frameCount}, (_, i) => page.screenshot({path: "frames/" + i + ".png"}))',
};

for (const [file, text] of Object.entries(blocked)) {
  test(`rejects ${file}`, t => {
    const result = run(t, { [file]: text });
    assert.equal(result.status, 1, result.stderr);
    assert.ok(result.stderr.includes(file), result.stderr);
  });
}

test('allows UI checks, still export, real-time recording and explicit bans', t => {
  const result = run(t, {
    'qa.mjs': 'for (const lang of languages) await page.screenshot({path: lang + ".png"})',
    'iframe.mjs': 'for (const iframe of page.frames()) await page.screenshot({path: iframe.name() + ".png"})',
    'export.ts': 'canvas.toBlob(savePng)',
    'film.ts': 'new MediaRecorder(canvas.captureStream(30))',
    'docs/guide.md': 'FFmpeg `image2pipe` 사용은 금지한다.\nimage2pipe is forbidden.',
  });
  assert.equal(result.status, 0, result.stderr);
});
