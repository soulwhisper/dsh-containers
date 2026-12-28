import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// The upstream installer owns first install and upgrades of its own bundled
// copy. A user-managed plugin or profile dependency takes precedence.
const home = process.env.DSH_HOME ?? '/data/dsh';
const profile = process.env.DSH_PROFILE ?? 'web';
if (profile === 'tavern') {
  const sourceRoot = '/opt/apps/dsh-tavern';
  const installer = join(sourceRoot, 'bin', 'bundled-scene-image-plugin.mjs');
  if (!existsSync(installer)) {
    console.warn('tavern: bundled scene-image installer is missing from the image');
  } else {
    const { installBundledSceneImagePlugin } = await import(pathToFileURL(installer).href);
    try {
      const result = installBundledSceneImagePlugin({
        sourceRoot,
        dataRoot: join(home, 'profile-data/tavern/data'),
        profileDir: join(home, 'profiles/tavern'),
      });
      if (['installed', 'upgraded'].includes(result.action)) console.error(`tavern: ${result.action} bundled dsh-tavern-image ${result.version}`);
      else if (result.action === 'unavailable') console.warn(`tavern: bundled dsh-tavern-image unavailable: ${result.reason}`);
    } catch {
      // Tavern itself treats a failed bundled install as non-fatal.
      console.warn('tavern: bundled dsh-tavern-image installation failed');
    }
  }
}
