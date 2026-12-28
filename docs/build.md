# Build and release

Use the repository root as the build context. `docker/web/` and
`docker/tavern/` each own a Dockerfile, runtime and profile. The shared launcher
patch is `docker/distribution.patch.yml`. Both builds use the DSH, Node and
pnpm pins in `versions.json`; neither Dockerfile builds or inherits the other.

## Check a change

Use Node `24.24.0` and pnpm `11.28.5` for this revision. The root lock is for
maintainer tools and tests, not an application install.

```bash
pnpm install --frozen-lockfile --ignore-scripts
node scripts/verify.mjs
node --test test/*.test.mjs
```

`verify.mjs` checks pins, licensing, lock and packaging rules, JavaScript syntax
and workflow policy. Behavioral tests exercise the patched Host and Connection,
mandatory authentication, state ownership, migration and rollback errors.

On same-repository PRs, the required `CI checks passed` job follows static
validation and change detection. Changes to image inputs or probes require
both images on native `linux/amd64` and `linux/arm64` runners. This includes
both READMEs and the two documentation files copied into the images. General
docs and unit tests alone do not require an image build. Direct field tests
install the two production runtimes on the runner and exercise the patches and
native PTY without Docker. They do not replace final-image smoke.

## Build locally

When a local build is needed, use the host's native platform (`linux/arm64` on
arm64). The Tavern build requires the full distribution commit for its source
link. Run from a clean checkout of the revision you intend to identify.

```bash
docker buildx build -f docker/web/Dockerfile --platform linux/amd64 \
  --target web --load -t dsh-web:local .
docker buildx build -f docker/tavern/Dockerfile --platform linux/amd64 \
  --target tavern --build-arg IMAGE_REVISION="$(git rev-parse HEAD)" \
  --load -t dsh-tavern:local .
```

The smoke harness takes one or more locally loaded candidate images. It needs
Docker and Playwright Chromium on the test host, not inside the application.

```bash
pnpm exec playwright install chromium
node scripts/smoke.mjs dsh-web:local dsh-tavern:local
```

Smoke resolves the supplied images to IDs. It uses isolated containers and
volumes, checks the required gate with a trusted proxy and Caddy over HTTPS,
then exercises real browser requests, WebSockets, restart, manager operations,
native addons and the product-specific payload. Do not substitute an older
registry release for the candidate.

## Build stages and source payload

| Target | Result |
| --- | --- |
| `distribution-source` | A per-image copy of the selected source and build inputs, preserving repository paths |
| `runtime-build` | Production runtime with the reviewed forward-auth package and exact DSH patches |
| `web-build` | Web profile, tools, skills and Market bridge |
| `tavern-source` | Pinned Tavern checkout, compatibility checks and upstream font helper |
| `profile-locks` | Tavern-only lock export, not a final application image |
| `tavern-build` | Frozen Tavern workspace, linked runtime, native profile and source archive |
| `web-application`, `tavern-application` | Independent final bases with non-root runtime defaults, health check and `tini` |
| `web`, `tavern` | Final images; choose the matching target in its own Dockerfile |

The audit payload at `/opt/dsh/distribution-source` contains the selected
recipe, runtime and profile inputs, relevant patches, `plugins/forward-auth/`,
selected build and runtime scripts, project manifests, licenses, notices, both
READMEs, `docs/source-build.md` and `docs/regulations.md`. Web also retains its
skill sources. Tests, CI and release scripts, deployment examples, repository
maintenance skills and general site content do not ship.

The installed scripts use flat paths under `/opt/dsh/scripts`, including
`entrypoint.sh` and `readiness.mjs`. Do not change deployed health checks to
use repository paths. The [Tavern archive](source-build.md) adds the upstream
source tree to the selected distribution sources.

## Web plugins and skills

`docker/web/profile/bundles.json` pins the initial npm versions in bundle order.
The builder adds the Market runtime link and the required base bundles. Web
commits **no runtime or profile lock**. pnpm resolves transitive dependencies
with a 60-minute release cooldown. Treat the published image digest as the
identity of the resolved tree, not the version list alone.

- The Web owner can update or remove the seeded profile plugins. A normal
  restart preserves removal. An explicit distribution migration can seed them
  again. Plugin code is replaceable; `/data/memory` is durable.
- Check compatibility with the exact DSH prerelease. Only add a reviewed
  `package@version` exception to `docker/web/profile/compatibility.json` when
  upstream lacks the corresponding release record. Never use a wildcard.
- The profile pre-approves build scripts only for `ssh2` and `cpu-features`.
  Existing owner approvals take precedence during migration. One `allowBuilds`
  key affects every plugin depending on that package.
- `docker/web/skills/` contains user-editable recommendations, not immutable
  scan roots. Use `<name>/SKILL.md` or a flat `<name>.md` with frontmatter.
  Keep the directory's `README` extensionless to avoid skill discovery.
- Web fetches Caveman from the latest GitHub **release tag**, preserving its
  license, notice and source record. It installs only the checksum-verified
  `rtk-oss-*` asset, not the BUSL-linked edition. Cached layers can reuse old
  downloads; use a clean builder for a deliberate refresh.

## Tavern main and locks

Renovate reports the `main` digest of `flizzywine/dsh-tavern`. It neither
selects compatibility nor authorizes release. Keep the last reviewed commit
until a candidate passes all of these checks:

1. Pin the full SHA. Use `<base>-preview.<first-eight-hex>` for the preview,
   not the upstream stable tag. Update the fetch, OCI labels, release metadata,
   notices and examples together. Do not change Web's release identity for a
   Tavern-only update.
2. Run upstream's compatibility policy against the **shared DSH 0.4 CLI** and
   pinned Node version, not a standalone runtime. Check the host-line sidebar
   version and patch against the profile workspace. Verify exact route, Origin
   and theme hashes before applying the upstream helper. See [patches](patches.md).
3. Review the native bundle set, including TTS and the separately installed
   scene-image package. The manager protects `dshTavern.managedBundles` and
   the corresponding patch rows. The runtime supplies `sharp` to the linked
   asset library. Do not add the Web skills, mobile or pocket packages.
4. Regenerate the affected [Tavern locks](source-build.md#locks-and-maintainer-operations)
   when the dependency graph changes. Never hand-edit them. The manual
   **Bootstrap missing profile locks** workflow only exports a missing profile
   lock for review; it cannot commit or publish it.
5. Require the native image matrix, including the authenticated source download.

`docker/plugins` links to `../plugins` in the checkout. This makes the runtime
manifest's `file:../../plugins/forward-auth` dependency resolve both there and
from `/opt/dsh/docker/runtime` in the build. The runtime's stable alias is
`/opt/dsh/runtime`. The profile lock uses absolute `link:` paths there and under
`/opt/apps/dsh-tavern`; `scripts/runtime/normalize-locks.mjs` keeps them valid
when the profile moves from the image seed to writable state.

## Release route

Only `web-<distribution>` and `tavern-<version>` tags matching `versions.json`
can publish. The tagged commit must be reachable from `main`. Each release job
builds and tests its own native candidate before pushing it to staging. The
combine job uses the two recorded manifest **digests**, not the staging tags,
to create and verify a new index. Existing versions must not be overwritten.
There is no branch, `latest` or `sha-` channel.

PR validation receives no publishing credentials. The release workflow uses
job-scoped package writes; only the release-notes step needs the GitHub App's
contents access. Verify the index and both platforms before [deployment](deploy.md).
Keep the prior digest and matching [state snapshots](operations.md#rollback).
