import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trimEnd();
const paths = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const banned = /\bmedia-api\b|image2pipe|\/v1\/renders|MEDIA_CAMERA_DEBUG/i;

function capturesVideo(text) {
  const screenshot = /\b(?:screenshot|save_screenshot|get_screenshot_as_png)\s*\(/i.test(text);
  const cdp = /\bcapture_?screenshot\b/i.test(text);
  if (!screenshot && !cdp && !/\.(?:toDataURL|toBlob)\s*\(/.test(text)) return false;

  const loop = /\b(?:for(?:\s+await)?|while|setInterval|requestAnimationFrame|Array\.from)\s*\(|\.(?:map|forEach)\s*\(/;
  const pythonLoop = /\bfor\s+\w+\s+in\b|\bwhile\s+[^:\n]+:/;
  if (!loop.test(text) && !pythonLoop.test(text)) return false;

  const frameLoop = /\b(?:for(?:\s+await)?|while)\s*\([^)]*\b(?:frames?|fps)\b(?!\s*\()|\bfor\s+(?:frame\s+in|\w+\s+in\s+.*(?:frame|fps))/i;
  const framePath = /\bframes?[/\\]|\bframe[-_.]?(?:\$?\{|%|\d|['"]\s*\+)/i;
  const frameBuffer = /\bframes?\.(?:push|append|map|forEach)\s*\(|\bframe\s*=\s*(?:await\s+)?\w+\.screenshot\s*\(/i;
  const counter = /\b(?:frame_?(?:count|index|number)|total_?frames|num_?frames)\b/i;
  const encoder = /\b(?:VideoEncoder|VideoWriter|addFrame|appendFrame|libx264)\b|(?:encoder|stdin)\.write\s*\(/i;
  return cdp || frameLoop.test(text) || framePath.test(text) || frameBuffer.test(text) ||
    counter.test(text) || encoder.test(text) || (screenshot && /\bffmpeg\b/i.test(text));
}

function fail(file, reason) {
  console.error(`${file}: ${reason}. Use WineGIS Filming to record MP4 in real time.`);
  process.exitCode = 1;
}

for (const file of paths.split('\0')) {
  if (!file || /^scripts\/check-no-frame-render(?:\.test)?\.mjs$/.test(file)) continue;
  if (/^web\/scripts\/media-api(?:[/.]|$)/i.test(file)) {
    fail(file, 'Removed media-api path');
    continue;
  }
  const path = join(root, file);
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) continue;
  const bytes = readFileSync(path);
  if (bytes.includes(0)) continue;
  let text = bytes.toString('utf8');
  if (/\.mdx?$/i.test(file)) text = text.replace(/^.*(?:금지한다|is forbidden)\.?[ \t]*$/gim, '');
  const match = text.match(banned);
  if (match) fail(file, `Forbidden reference: ${match[0]}`);
  if (capturesVideo(text)) fail(file, 'Frame capture loop');
}

if (!process.exitCode) console.log('No frame-by-frame rendering found.');
