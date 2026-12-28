// SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, realpath, rename } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gateMembers, gateDeclarations, gateClassDeclarations } from './host-gate.mjs';

const upstreamVersion = '0.4.0-rc.1';
const hashes = {
  host: '3bd04d826975d2ccb8a9e082d2c65959e78677ac6e2adbd11f7d411dc0685f4f',
  types: '73e8a790aa650037fe9fbc929e397f22540c384791489f051fc865f682e406ce',
  manager: 'f3459ea45b7709f9f944d9341b40ac760543835362bd1284e0b57f175f851ced',
  boot: '301398a745bafd73cae5137f0b580c6dfe484f281da67ebc3845a1c89ebc589e',
};
function replaceOnce(source, before, after) {
  if (source.split(before).length !== 2) throw new Error('forward-auth patch: upstream structure mismatch');
  return source.replace(before, after);
}
export function patchSource(kind, source, version = upstreamVersion) {
  if (version !== upstreamVersion) throw new Error(`forward-auth patch: unsupported DSH ${version}`);
  if (createHash('sha256').update(source).digest('hex') !== hashes[kind]) throw new Error(`forward-auth patch: ${kind} exact source hash mismatch`);
  if (kind === 'types') {
    source = replaceOnce(source, 'export declare class WebServer extends Service {', 'export declare class WebServer extends Service {' + gateClassDeclarations);
    source = replaceOnce(source, 'export default WebServer;', gateDeclarations + '\nexport default WebServer;');
  } else if (kind === 'boot') {
    source = replaceOnce(source, 'const requiredStartupEntryIds = new Set([', 'const requiredStartupEntryIds = new Set([\n\t"distribution-forward-auth",');
    source = replaceOnce(source, '\t\tawait auditStartupEntries(ctx, binName);\n\t\treturn ctx;', '\t\tawait auditStartupEntries(ctx, binName);\n\t\tctx.provide("distributionStartupReady", true);\n\t\treturn ctx;');
  } else if (kind === 'manager') {
    source = replaceOnce(source, '\t\t\tthis.profile = ctx.profileContext;', `\t\t\tthis.profile = ctx.profileContext;
\t\t\tconst managed = readProfileManifest("dsh", this.profile.dir).dshTavern;
\t\t\tPROTECTED_PLUGINS.add("@soulwhisper/dsh-forward-auth");
\t\t\tPROTECTED_PLUGINS.add("@deepseek-ai/dsh-app-boot");
\t\t\tPROTECTED_PLUGINS.add("@deepseek-ai/dsh-host-authentication-token");
\t\t\tPROTECTED_PLUGINS.add("@deepseek-ai/dsh-client-remote-connection");
\t\t\tfor (const name of managed?.managedDependencies ?? []) PROTECTED_PLUGINS.add(name);
\t\t\tfor (const name of managed?.managedBundles ?? []) {
\t\t\t\tthis.managementBundles.add(name);
\t\t\t\tfor (const row of this.bundleRows(name)) PROTECTED_PLUGINS.add(row.name);
\t\t\t}`);
    source = replaceOnce(source, 'const known = specPackageName(spec, before, this.profile.dir);', 'const known = specPackageName(spec, before, this.profile.dir);\n\t\t\t\tif (known !== undefined && (PROTECTED_PLUGINS.has(known) || this.protectsManager(known))) throw new ManagementFailure("management-required");');
  } else if (kind === 'host') {
    source = replaceOnce(source, '\tconfig;\n\tstatic Config', '\tconfig;\n' + gateMembers + '\n\tstatic Config');
    // Run before the request waterfall: it can answer without route authorization.
    source = replaceOnce(source, '\t\tconst listener = (req, res) => {', '\t\tconst listener = (req, res) => {\n\t\t\tif (!this.runRequiredAccessGate("http", req, res)) return;');
    source = replaceOnce(source, 'const request = {\n\t\t\t\t\theaders: req.headers,', 'const request = {\n\t\t\t\t\theaders: this.requiredAccessGate?.authorizationHeaders?.(req) ?? req.headers,');
    source = replaceOnce(source, '\t\t\tthis.server.on("upgrade", (req, socket, head) => {', '\t\t\tthis.server.on("connection", (socket) => {\n\t\t\t\tthis.requiredAccessSockets.add(socket);\n\t\t\t\tsocket.once("close", () => this.requiredAccessSockets.delete(socket));\n\t\t\t});\n\t\t\tthis.server.on("upgrade", (req, socket, head) => {');
    source = replaceOnce(source, '\t\t\t\tlet route;', '\t\t\t\tif (!this.runRequiredAccessGate("upgrade", req, socket)) return;\n\t\t\t\tlet route;');
    source = replaceOnce(source, '\t\t\treturn async () => {\n\t\t\t\tconst serverClosed', '\t\t\treturn async () => {\n\t\t\t\tthis.requiredAccessGate = undefined;\n\t\t\t\tfor (const socket of this.requiredAccessSockets) socket.destroy();\n\t\t\t\tconst serverClosed');
  } else throw new Error('forward-auth patch: unknown source kind');
  return source;
}

// Visit pnpm store package roots and their symlink aliases once, not application sources.
async function packageRoots(nodeModules, found = new Set(), seen = new Set()) {
  let canonical;
  try { canonical = await realpath(nodeModules); } catch (error) { if (error.code === 'ENOENT') return found; throw error; }
  if (seen.has(canonical)) return found;
  seen.add(canonical);
  for (const entry of await readdir(nodeModules, { withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const path = join(nodeModules, entry.name);
    if (entry.name === '.pnpm') {
      for (const item of await readdir(path, { withFileTypes: true })) if (item.isDirectory()) await packageRoots(join(path, item.name, 'node_modules'), found, seen);
    } else if (entry.name.startsWith('@')) {
      for (const item of await readdir(path)) {
        const root = await realpath(join(path, item));
        found.add(root);
        await packageRoots(join(root, 'node_modules'), found, seen);
      }
    } else if (!entry.name.startsWith('.')) {
      const root = await realpath(path);
      found.add(root);
      await packageRoots(join(root, 'node_modules'), found, seen);
    }
  }
  return found;
}
export async function patchInstallation(runtime) {
  const pending = [];
  const counts = { host: 0, manager: 0, boot: 0 };
  const selected = [];
  for (const root of await packageRoots(join(resolve(runtime), 'node_modules'))) {
    const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
    const kind = manifest.name === '@deepseek-ai/dsh-host-webserver' ? 'host' : manifest.name === '@deepseek-ai/dsh-plugin-manager' ? 'manager' : manifest.name === '@deepseek-ai/dsh-app-boot' ? 'boot' : undefined;
    if (!kind) continue;
    if (manifest.version !== upstreamVersion) throw new Error(`forward-auth patch: unsupported ${manifest.name} version ${manifest.version}`);
    selected.push({ manifest, kind, root });
  }
  if (!selected.some(item => item.kind === 'host') || !selected.some(item => item.kind === 'manager') || !selected.some(item => item.kind === 'boot')) throw new Error('forward-auth patch: required host/manager/app-boot packages not found');
  for (const { manifest, kind, root } of selected) {
    counts[kind]++;
    for (const [fileKind, path] of [[kind, join(root, 'lib/index.js')], ...(kind === 'host' ? [['types', join(root, 'lib/types/index.d.ts')]] : [])]) {
      pending.push([path, patchSource(fileKind, await readFile(path, 'utf8'), manifest.version)]);
    }
  }
  // Validate every package before writing any package. Never accept an unknown/already patched input.
  // pnpm may hardlink both runtimes and the store to the same inode.
  // Replace the directory entry rather than mutating another installation.
  for (const [path, content] of pending) {
    const temporary = `${path}.dsh-patch`;
    await writeFile(temporary, content, { flag: 'wx' });
    await rename(temporary, path);
  }
  return counts;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 3) throw new Error('Usage: node patch-host.mjs RUNTIME_DIRECTORY');
  console.log('forward-auth required gate installed:', await patchInstallation(process.argv[2]));
}
