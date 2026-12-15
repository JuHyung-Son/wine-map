import { randomBytes } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const tokenPath = join(homedir(), '.config', 'winegis', 'media-api.token');

function fileToken(path) {
  const stat = lstatSync(path);
  if (!stat.isFile() || (stat.mode & 0o777) !== 0o600 || stat.uid !== process.getuid()) {
    throw new Error('Expected a private token file (0600)');
  }
  const value = readFileSync(path, 'utf8').trim();
  if (!value || /\s/.test(value)) throw new Error('Invalid token file');
  return value;
}

export function loadToken() {
  return process.env.WINEGIS_MEDIA_API_TOKEN || fileToken(tokenPath);
}

export function initToken(path = tokenPath) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  try {
    writeFileSync(path, randomBytes(32).toString('hex') + '\n', { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  fileToken(path);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv[2] !== 'init') throw new Error();
    initToken();
    console.log('Media API token file ready (0600).');
  } catch {
    console.error('Cannot initialize the media API token. Check file ownership and permissions (0600).');
    process.exitCode = 1;
  }
}
