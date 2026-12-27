import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { loadConfig } from '../src/config.js';

const project = fileURLToPath(new URL('..', import.meta.url));

test('setup writes settings that work, and never overwrites them', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'lead-desk-'));
  t.after(() => rmSync(folder, { recursive: true }));
  copyFileSync(join(project, '.env.example'), join(folder, '.env.example'));
  const setup = () => execFileSync(process.execPath, [join(project, 'scripts/setup.js')], { cwd: folder, encoding: 'utf8' });

  const said = setup();
  const text = readFileSync(join(folder, '.env'), 'utf8');
  const config = loadConfig(parseEnv(text));
  assert.equal(config.aiMode, 'demo');
  assert.notEqual(config.webhookKey, config.adminPassword);
  assert.ok(!said.includes(config.adminPassword), 'the password is not printed');
  setup();
  assert.equal(readFileSync(join(folder, '.env'), 'utf8'), text);
});

test('missing or short secrets stop the program with a clear message', () => {
  assert.throws(() => loadConfig({}), /WEBHOOK_KEY[\s\S]*ADMIN_PASSWORD/);
  const good = { WEBHOOK_KEY: 'k'.repeat(16), ADMIN_PASSWORD: 'p'.repeat(12) };
  assert.equal(loadConfig(good).host, '127.0.0.1');
  assert.throws(() => loadConfig({ ...good, OUTBOUND_URL: 'https://example.com' }), /OUTBOUND_SECRET/);
  assert.throws(() => loadConfig({ ...good, AI_MODE: 'real' }), /AI_MODE/);
  assert.throws(() => loadConfig({ ...good, PORT: 'abc' }), /PORT/);
  assert.throws(() => loadConfig({ ...good, TIME_ZONE: 'Riyadh' }), /TIME_ZONE/);
});

test('a port that is in use is reported, not hidden', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'lead-desk-'));
  const other = createServer().listen(0, '127.0.0.1');
  await once(other, 'listening');
  t.after(() => { other.close(); rmSync(folder, { recursive: true }); });
  const env = {
    ...process.env, PORT: other.address().port, HOST: '127.0.0.1', DB_PATH: join(folder, 'leads.db'), AI_MODE: 'demo',
    WEBHOOK_KEY: 'k'.repeat(16), ADMIN_PASSWORD: 'p'.repeat(12),
  };
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(project, 'src/server.js')], { env, encoding: 'utf8', timeout: 10_000 });
  assert.equal(status, 1);
  assert.match(stderr, /already in use/);
  assert.equal(stdout, '');
});
