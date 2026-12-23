import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:8090');
assert.ok(['http:', 'https:'].includes(base.protocol) && ['127.0.0.1', 'localhost'].includes(base.hostname), 'Use a local server');
assert.ok(process.env.CHROME, 'Set CHROME to a chrome-headless-shell binary');

const cases = ['language-switcher', 'language-country', 'language-core', 'language', 'language-links', 'rhone-language', 'language-other-regions'];
const failures = [];
for (const name of cases) {
  console.log(`\n=== ${name} ===`);
  const result = spawnSync(process.execPath, [`web/scripts/${name}.mjs`, base.origin], {
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    stdio: 'inherit',
  });
  if (result.status !== 0) failures.push(`${name}: ${result.error?.message ?? result.signal ?? result.status}`);
}
assert.deepEqual(failures, [], 'Language E2E failures');
