import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, lstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function validate(value) {
  if (!/^[!-~]+$/.test(value)) throw new Error('Invalid recorder token');
  return value;
}

export function token(create = false) {
  if (process.env.WINEGIS_RECORDER_TOKEN?.trim()) return validate(process.env.WINEGIS_RECORDER_TOKEN.trim());
  const dir = join(homedir(), '.config', 'winegis');
  const file = join(dir, 'recorder.token');
  if (create) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    try {
      writeFileSync(file, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  const stat = lstatSync(file);
  if (!stat.isFile() || (stat.mode & 0o777) !== 0o600) throw new Error('Expected a private 0600 recorder.token');
  return validate(readFileSync(file, 'utf8').trim());
}
