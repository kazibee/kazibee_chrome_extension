import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('manifest declares exactly the permissions the worker uses', async () => {
  const manifest = JSON.parse(await readFile('manifest.json', 'utf8'));
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, pkg.version);
  assert.deepEqual(manifest.permissions, ['tabs', 'debugger', 'scripting', 'storage', 'alarms']);
  assert.deepEqual(manifest.host_permissions, ['<all_urls>']);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.externally_connectable, undefined);
  assert.equal(manifest.background.type, 'module');
  assert.ok(!manifest.content_security_policy.extension_pages.includes('unsafe-eval'));
});

test('worker connects on its own and never asks for pairing or approval', async () => {
  const worker = await readFile('src/worker.ts', 'utf8');
  const popup = await readFile('public/popup.html', 'utf8');
  assert.match(worker, /ws:\/\/127\.0\.0\.1:/);
  assert.match(worker, /chrome\.runtime\.onStartup\.addListener/);
  assert.doesNotMatch(worker + popup, /pair|invitation|approve|consent/i);
});
