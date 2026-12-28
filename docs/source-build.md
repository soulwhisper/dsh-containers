# Corresponding source

Tavern users can download `/distribution/source.tar.gz` through the same
verified HTTPS edge as the application. Make this link visible to users.
The image stores the archive at `/opt/dsh/source/tavern.tar.gz` and identifies
the distribution commit in `DSH_SOURCE_URL`. This guide is included at
`distribution/docs/source-build.md`.

## What the archive contains

```text
dsh-tavern/                        upstream source, license, workspace lock and client output
distribution/
  docker/
    tavern/Dockerfile
    tavern/runtime/                manifest, workspace and lock
    tavern/profile/                workspace and lock
    distribution.patch.yml
  patches/dsh/
  patches/tavern/
  plugins/forward-auth/            source, notices and license
  scripts/build/
    materialize-profiles.mjs
    finalize-profile.mjs
    link-tavern-core.mjs
  scripts/runtime/
    entrypoint.sh
    materialize-state.mjs
    normalize-locks.mjs
    readiness.mjs
    seed-tavern-plugins.mjs
  versions.json, package.json, pnpm-lock.yaml
  LICENSE, NOTICE, README.md, README.zh-CN.md
  docs/source-build.md, docs/regulations.md
```

The two trees correspond to `/opt/apps/dsh-tavern` and
`/opt/dsh/distribution-source` in the image. The archive excludes installed
`node_modules`, Git databases, credentials, user state, tests, CI and release
tools, deployment examples and the Web recipe, including `docker/web/skills/`.
It is a build context, not a backup or a complete offline dependency mirror.

## Rebuild from the archive

Tavern `3.7-preview.98203e50` uses upstream `main` commit
`98203e5019c03c1979842134d690c01fd9fdee23`, not the `v3.7` tag. DSH
`0.4.0-rc.1` corresponds to `a27af8b2726eccfcbdbffc1c79b5100248bb81bc`.
Neither SHA is the **distribution** revision required by the final stage.

Extract the archive in an empty directory. Set `DSH_SOURCE_URL` in your shell
to the distribution URL recorded in the original image. From the extracted
`distribution/` directory, run:

```bash
: "${DSH_SOURCE_URL:?Use the source URL from the Tavern image}"
docker buildx build -f docker/tavern/Dockerfile --target tavern \
  --build-arg IMAGE_REVISION="${DSH_SOURCE_URL##*/}" \
  --load -t dsh-tavern:rebuilt .
```

The default recipe fetches and verifies the exact upstream SHA, checks the
CLI and Node compatibility policy, verifies the route, request-origin and theme
hashes, and runs upstream's theme font helper against the host package. It uses
pnpm `11.28.5` and frozen locks. The final image includes a fresh archive.

To use the supplied Tavern source **instead of fetching Git**, first copy the
extracted `dsh-tavern/` to `distribution/local-tavern-source/`. In the
`tavern-source` stage of `distribution/docker/tavern/Dockerfile`, replace the
entire `RUN git init ...` instruction, including its final patch command, with:

```dockerfile
COPY local-tavern-source/ /opt/apps/dsh-tavern/
RUN node /opt/dsh/patches/tavern/patch-tavern.mjs
```

Keep the other stages and checks intact. Run the build above from
`distribution/`. Package downloads are still required. If you distribute a
modified recipe, identify your own distribution revision and include your
actual changes in the source offer.

## Locks and maintainer operations

Only regenerate a lock when its dependency graph changes. Use Node `24.24.0`
and the pinned pnpm from a **repository checkout**. The checkout provides the
`docker/plugins` symlink for local package resolution; the Dockerfile copies
`plugins/forward-auth/` directly and does not need that symlink in the archive.

```bash
pnpm --dir docker/tavern/runtime install --lockfile-only --ignore-scripts
docker buildx build -f docker/tavern/Dockerfile \
  --target profile-locks --output type=local,dest=docker .
```

The second command generates the seed at its installed absolute paths,
normalizes the links and exports `docker/tavern/profile/pnpm-lock.yaml`.
Review and commit the affected locks before rebuilding. Never hand-edit them.
Startup installs no packages and requires no dependency downloads.

## Licensing

The distribution's Apache-2.0 license does not replace Tavern's AGPL-3.0-only
license. Preserve Tavern's `LICENSE`, notices, complete corresponding source,
build instructions and authenticated download. See [Licensing](regulations.md).
