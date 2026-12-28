# Upstream patches

Each image verifies and patches its own dependencies at build time. A version,
hash or anchor mismatch stops the build. Host and Market patchers replace local
directory entries rather than writing through pnpm hardlinks: patching Web
must not change another installation that shares its store. No patch runs at
startup.

## Patch set

| Patch | Upstream pin | What it does |
| --- | --- | --- |
| `patches/dsh/patch-host.mjs` | DSH `0.4.0-rc.1` (both images) | Adds the mandatory pre-dispatch gate, startup-readiness marker and manager protection. Verifies exact host, types, manager and boot inputs. |
| `patches/market/patch-market.mjs` | dshmarket `1.89.1` | Gives the Web market an `OfficialDesktopRuntime` backed by `pluginManager`, so package operations use manager admission instead of the CLI path. |
| `patches/tavern/patch-tavern.mjs` | Tavern preview commit `98203e5019c03c1979842134d690c01fd9fdee23` | Checks the upstream CLI policy, route, request-origin and theme hashes, then runs the upstream theme font helper. |
| Tavern sidebar | `dsh-better-sidebar@0.36.0` | Pinned in the Tavern profile lock. Preserve pre-resume thread history when changing this pin. |

## Why each patch exists

### Host gate and boot policy

DSH `0.4.0-rc.1` provides `connection.authentication`, but registering a
provider does not guarantee a mandatory check before every HTTP route and
WebSocket upgrade, or that a missing auth component fails closed.

The Host patch adds that guarantee:

- `registerRequiredAccessGate()` accepts one synchronous gate.
- The gate runs before HTTP dispatch and before `upgrade`.
- A missing gate or gate exception leaves the listener denied with 503.
- Shutdown destroys tracked sockets.
- App boot marks only `distribution-forward-auth` as required. Web bundled
  plugins, including `dsh-market` and `dsh-context`, remain removable
  recommendations. If forward-auth never registers, the Host gate still denies
  all traffic.
- The manager protects forward-auth, app-boot and Tavern's
  `dshTavern.managedBundles`/plugin rows from disable/removal and direct
  known-spec installation. Tavern native bundle entries are restored from
  the immutable seed on restart.

The local plugin registers the gate through the patched API. Its native
`connection.authentication` provider returns an owner `Peer` only for the
request the gate verified. There is no browser DSH login, cookie exchange,
launch-token or QR fallback. See [Authentication](forward-auth.md).

### Market admission bridge

The Web market is a package manager. Its upstream Web branch is handed no managed
runtime, so it can fall back to a CLI subprocess. That path bypasses the
distribution's native manager admission and protected modules. The patch supplies
`createOfficialDesktopRuntime(() => hostCtx.get('pluginManager'), ...)` and
disposes it with the routes. It does not add a second package manager.

### Tavern compatibility

Run the pinned workspace's `assertCompatibleDshVersion` with the shared DSH
version, CLI mode, actual Node version and `keepCliRuntime: true`. The build
verifies `routes.js` against `routesSha256` and `request-origin.js` against
`originSha256` from `versions.json`. It also checks the same-origin conditions
for paid voice and asset generation. Neither source file is modified.

The font change is upstream installer behavior, not a distribution-authored
patch: upstream `bin/profile-installation.mjs` calls `bin/theme-font-limit.mjs`
after resolving the host theme. This container builds the profile itself, so
the build applies the same helper. The theme package name/version and the exact
`lib/index.js` and `lib/client.js` hashes are verified first; a hash mismatch
fails the build instead of applying the helper to drifted bytes.

### Sidebar history fix

Tavern's `hostLinePackages` selects the sidebar version and patch for the
pinned DSH line. The profile builder checks them against
`docker/tavern/profile/pnpm-workspace.yaml` before copying the upstream patch.
It prefers the inherited seed boundary to later `session/end-seed` markers so
a resume does not hide earlier thread history. Test a resumed thread when
updating this patch. Web selects its sidebar independently.

## Updating upstream

1. Update the version/commit and all coupled hashes in `versions.json`.
2. Recompute the exact source hashes and rebase only the local change.
3. Review CLI compatibility, the route and origin checks and the theme anchors.
   Port or remove a patch when the upstream behavior changes; never weaken a check.
4. Regenerate the affected Tavern locks if its dependency graph changed.
5. Run `node scripts/verify.mjs` and `node --test test/*.test.mjs`. Require
   both images to pass native build and smoke in CI.
6. For Tavern, rebuild the source archive and verify the authenticated download
   still contains the modified source and build recipe.

A failure in this directory is an upstream break. Fix or revert the pin; do not
weaken a hash/anchor check, add a fallback, or move a patch into the runtime
plugin. A version-only Renovate PR is intentionally incomplete until the coupled
source, hashes and locks are updated by a human.
