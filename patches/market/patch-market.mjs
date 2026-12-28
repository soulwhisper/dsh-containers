// Applies a bounded patch to dshmarket (MIT); see NOTICE and its bundled LICENSE.
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const version = '1.89.1';
const originalHash = '8d160987ddea92d0ee3bb2f7b63a7cbe986d979d9113dae725dcbb5d14f6de01';
const patchedHash = 'e50ad4b5223d235ef92b293f15fb5dddccedb0c17438ba14e4c545783692ffb4';
const original = `            host.effect(() => {
                const restoreTrustedHosts = useTrustedHosts(ctx);
                const disposeRoutes = mountMarketRoutes(host, resolved, undefined, agentsLookupOf(ctx));
                return () => {
                    const routesDisposed = disposeRoutes();
                    restoreTrustedHosts();
                    return routesDisposed;
                };
            }, 'dsh-market: http routes');`;
const replacement = `            host.effect(() => {
                // The distribution owns package admission; never bypass it via a CLI subprocess.
                const runtime = createOfficialDesktopRuntime(() => hostCtx.get('pluginManager'), resolved.profile, resolved.profileDirectory, hostPackageManagerOf(profileContext));
                const restoreTrustedHosts = useTrustedHosts(ctx);
                const disposeRoutes = mountMarketRoutes(host, resolved, runtime, agentsLookupOf(ctx));
                return async () => {
                    const routesDisposed = disposeRoutes();
                    restoreTrustedHosts();
                    await routesDisposed;
                    await runtime.dispose();
                };
            }, 'dsh-market: managed Web routes');`;
const digest = source => createHash('sha256').update(source).digest('hex');

export async function patchMarket(directory) {
  const manifest = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
  if (manifest.name !== 'dshmarket' || manifest.version !== version) {
    throw new Error(`Unsupported market release: the managed runtime requires dshmarket ${version}`);
  }
  const path = join(directory, 'lib/index.js');
  const source = await readFile(path, 'utf8');
  const hash = digest(source);
  if (hash === patchedHash) return;
  if (hash !== originalHash || source.split(original).length !== 2) {
    throw new Error('Market artifact differs from the reviewed release; refusing an unverified patch');
  }
  const patched = source.replace(original, replacement);
  if (digest(patched) !== patchedHash) throw new Error('Managed market patch identity mismatch');
  // Leave the hardlinked store and Tavern's unmodified Market intact.
  await writeFile(`${path}.dsh-patch`, patched, { flag: 'wx' });
  await rename(`${path}.dsh-patch`, path);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw new Error('Usage: patch-market.mjs MARKET_DIRECTORY');
  await patchMarket(resolve(process.argv[2]));
}
