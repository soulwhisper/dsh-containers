# Corresponding source

This page describes the complete modified Tavern source and the inputs needed to
rebuild the Tavern image. It is included in the source archive at
`distribution/docs/source-build.md`.

## What the archive contains

```text
tavern.tar.gz
  dsh-tavern/
    complete flizzywine/dsh-tavern source at
    98203e5019c03c1979842134d690c01fd9fdee23
    (AGPL license, upstream lock, checked-in client output; routes.js is
    unchanged and hash-verified, and upstream's theme font helper is applied
    to the host theme at build time)
  distribution/
    docker/tavern.Dockerfile
    docker/runtime/tavern/ (manifest, workspace, lock)
    docker/profiles/tavern/ (workspace and committed lock)
    docker/profiles/distribution.patch.yml
    patches/dsh/ patches/tavern/
    plugins/forward-auth/ (source, notices, licenses)
    scripts/entrypoint.sh, materialize-state.mjs, normalize-locks.mjs,
            materialize-profiles.mjs, floating-bundles.mjs, readiness.mjs,
            finalize-profile.mjs, link-tavern-core.mjs,
            seed-tavern-plugins.mjs
    versions.json, package.json, pnpm-lock.yaml
    LICENSE, NOTICE, README.md, README.zh-CN.md
    docs/source-build.md, docs/regulations.md
```

The archive does **not** contain user state, credentials, `/workspace`, installed
`node_modules`, Git object databases, test/smoke harnesses, deploy examples, CI
workflows, general documentation, the repository `.agents/` maintainer skill or
the Web-only `docker/skills/` source payload. The image retains the Tavern
checkout at `/opt/apps/dsh-tavern` and the distribution inputs at
`/opt/dsh/distribution-source`; the authenticated route is
`/distribution/source.tar.gz` and `DSH_SOURCE_URL` identifies the distribution
commit.

The archive is Tavern-only and deliberately omits the Web recipe, Web runtime,
Web profile/plugins, `docker/skills/`, Caveman and RTK. Those are resolved only
when building the independent Web image; use the published Web digest or the
Web build recipe in the repository for that release. See [Build](build.md).

## Rebuild from the archive

Tavern `3.7-preview.98203e50` is a commit-pinned preview, not the `v3.7` tag.
It uses DSH `0.4.0-rc.1` at `a27af8b2726eccfcbdbffc1c79b5100248bb81bc`.
The pinned DSH/Tavern source graph is reproducible from the distribution commit
identified by `DSH_SOURCE_URL`; rebuild it from the independent Tavern recipe:

```bash
docker buildx build -f docker/tavern.Dockerfile --target tavern \
  --build-arg IMAGE_REVISION=<that-40-hex-commit> .
```

The Dockerfile verifies the pinned Tavern commit, installs the committed locks
with pnpm 11.28.5, verifies the exact route and theme hashes, applies upstream's
theme font helper to the host theme, retains the full linked source and builds
the archive. It installs no browser or desktop stack.

To rebuild from the already-modified source supplied in the archive without
redownloading the Tavern Git tree:

1. Use `distribution/` as the Docker build context.
2. Copy `dsh-tavern/` into `distribution/local-tavern-source/`.
3. In the `tavern-source` stage, replace only the Git
   init/fetch/checkout commands with a `COPY local-tavern-source/
   /opt/apps/dsh-tavern/` step. Keep the
   `node /opt/dsh/patches/tavern/patch-tavern.mjs` invocation after the
   `COPY` so route/theme hashes are verified and the upstream font helper is
   applied.
4. If you change the theme package, update and verify
   `versions.json.tavern.theme` first.
5. Keep the later stages, frozen source install and profile locks unchanged.

Removing `local-tavern-source/` after the build is fine; it is not part of the
image archive.

## Locks and maintainer operations

For deliberate dependency changes, regenerate the runtime lock with Node 24.24.0:

```bash
pnpm --dir docker/runtime/tavern install --lockfile-only --ignore-scripts
```

Regenerate profile locks from the exact in-image absolute source paths:

```bash
docker buildx build -f docker/tavern.Dockerfile \
  --target profile-locks --output type=local,dest=docker .
```

Review and commit every changed lock before rebuilding. Startup performs no
package installation or network fetch. Dependency tarballs remain obtainable
from the sources and integrity hashes in the included locks.

## Licensing

Distribution Apache-2.0 licensing does not replace the Tavern AGPL license.
Retain the Tavern `LICENSE`, copyright notices, these source/build inputs and the
authenticated corresponding-source download when redistributing Tavern. See
[Licensing](regulations.md).
