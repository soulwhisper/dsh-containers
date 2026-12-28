import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Web and Tavern recipes are independent and do not leak assets', async () => {
  const web = await read('docker/web/Dockerfile');
  const tavern = await read('docker/tavern/Dockerfile');
  const versions = JSON.parse(await read('versions.json'));

  assert.match(web, /COPY docker\/web\/runtime\/package\.json/u);
  assert.match(web, /--no-frozen-lockfile/u);
  assert.doesNotMatch(web, /dsh-tavern|tavern\/pnpm-lock|seed-tavern|wrongbook/u);
  assert.doesNotMatch(web, /FROM (?:tavern|web)-application AS tavern/u);

  assert.match(tavern, /--frozen-lockfile/u);
  assert.ok(tavern.includes(`io.github.soulwhisper.dsh-tavern.commit="${versions.tavern.commit}"`));
  assert.doesNotMatch(tavern, /wrongbook|seed-tavern-tools/u);
  assert.doesNotMatch(tavern, /dsh-context|dsh-mnemon|dsh-ssh|dshmarket|docker\/web\/|rtk-oss/u);
  assert.doesNotMatch(tavern, /FROM web-application/u);

  const recipe = await read('scripts/build/materialize-profiles.mjs');
  assert.match(recipe, /dependencies\['dsh-asset-library'\]/u);
  assert.match(recipe, /dependencies\['dsh-tavern-stage'\]/u);
  assert.doesNotMatch(recipe, /versions\.ecosystem/u);

  assert.match(web, new RegExp(`version="${versions.distribution}"`, 'u'));
  assert.match(tavern, new RegExp(`version="${versions.tavern.version}"`, 'u'));
});

test('Web profile bundles memory and integration plugins without a committed lock', async () => {
  const webRecipe = JSON.parse(await read('docker/web/profile/bundles.json'));
  for (const name of ['dsh-context', 'dsh-mnemon', '@michengai/dsh-automation',
    '@xmanrui/dsh-im', 'dsh-better-sidebar', '@linxin666/dsh-ssh', 'dsh-session-manager']) {
    assert.match(webRecipe[name], /^\d+\.\d+\.\d+$/u, `Web seed pins ${name}`);
  }
  assert.match(await read('scripts/runtime/entrypoint.sh'), /\/data\/memory/u);
  assert.match(await read('docker/web/profile/pnpm-workspace.yaml'), /ssh2: true/u);
  const patch = await read('docker/web/profile/cordis.patch.yml');
  assert.match(patch, /storageScope: custom/u);
  assert.match(patch, /dataDir: \/data\/memory\/mnemon/u);
  const compatibility = JSON.parse(await read('docker/web/profile/compatibility.json'));
  assert.deepEqual(compatibility, {}, 'No forced compatibility overrides for migrated plugins');
  await assert.rejects(read('docker/web/profile/pnpm-lock.yaml'), { code: 'ENOENT' });
});

test('deployment examples carry the memory root and MCP mount shape', async () => {
  assert.match(await read('deploy/docker/compose.yaml'), /\n    volumes:\n      - dsh-web-data:\/data/u);
  assert.match(await read('deploy/kubernetes/dsh-web.yaml'), /- name: data\n\s+mountPath: \/data/u);
  const mcp = await read('deploy/docker/cordis.patch.mcp.example.yml');
  for (const id of ['mcp-search', 'mcp-cluster', 'mcp-home']) assert.match(mcp, new RegExp(`id: ${id}`, 'u'));
  assert.match(mcp, /Authorization: "Bearer </u);
});
