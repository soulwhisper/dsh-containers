# Architecture

The distribution packages two browser applications on one reviewed DSH line.
It shares authentication and state-handling code, not a running process,
profile, volume, or final Docker stage. The edge authenticates users; DSH owns
their workspace and model access. There is no separate account service.

## Images and profiles

| Decision | Web | Tavern |
| --- | --- | --- |
| Intended use | General DSH workspace with Market and owner-managed plugins | Dedicated workspace for the native Tavern bundles |
| Source revision | DSH release plus a distribution revision | Reviewed commit on `flizzywine/dsh-tavern` `main` compatible with the shared DSH 0.4 CLI |
| Dependency resolution | Exact direct plugin pins, build-resolved dependency tree | Committed runtime and profile locks, plus the upstream workspace lock |
| Owner changes | Remove or update Web plugins and edit seeded skills | Manager protects the native bundles; startup restores missing managed entries and links |
| Image-specific assets | Mnemon CLI, Caveman skill and RTK OSS | Tavern source, scene-image installer, asset library, stage and TTS |

The image names are `ghcr.io/soulwhisper/dsh-web` and
`ghcr.io/soulwhisper/dsh-tavern`. `versions.json` selects the source revisions
and independent release tags. A preview suffix identifies the upstream commit,
not a release of the same base version. Release builds test native amd64 and
arm64 artifacts before assembling a multi-architecture index. Deploy its digest.

## Trust path

```mermaid
flowchart TD
    B[Browser] -->|HTTPS or WSS| E[SSO or Basic Auth proxy]
    E -->|Private connection| G[Required Host gate]
    G -->|Verified peer and subject| N[Native Host and Origin checks]
    G -->|Missing or invalid proof| X[Denied]
    N -->|Owner Peer| A[DSH routes and WebSockets]
    N -->|Rejected| X
```

The edge removes client identity headers and injects exactly one verified
subject. Password authentication ends at the proxy: do not forward the browser's
`Authorization` header. Restrict the private listener to that proxy even when
its address is in the gate's allowlist.

The patched Host calls the gate before HTTP request hooks or upgrade dispatch.
The gate uses the actual TCP peer, not `X-Forwarded-For`. The native
`connection.authentication` provider recognizes the verified request's headers
and socket; it does not issue a reusable browser login. Missing or broken
admission denies access. See [authentication](forward-auth.md) and
[why the Host is patched](patches.md#host-gate-and-boot-policy).

## Repository map

| Path | Responsibility |
| --- | --- |
| `versions.json` | Shared DSH, Node and package manager pins; separate image versions, release tags and upstream hashes |
| `docker/web/` | `Dockerfile`, `runtime/`, `profile/` and optional `skills/`; `profile/bundles.json` owns initial plugin versions |
| `docker/tavern/` | `Dockerfile`, `runtime/` and `profile/`, including both generated locks |
| `docker/distribution.patch.yml` | Shared launcher settings, distinct from an owner's writable patch |
| `plugins/forward-auth/` | Admission, owner provider, readiness and authenticated source route |
| `patches/{dsh,market,tavern}/` | Build-time patching and exact upstream checks |
| `scripts/build/` | Generate the seed, stabilize immutable links and link the Tavern workspace |
| `scripts/runtime/` | Start DSH, materialize state, normalize lock links, seed scene images and check readiness |
| `scripts/ci/`, `test/` | Native field and image probes, and local regression tests |
| `scripts/release/`, `.github/workflows/` | Release metadata and verification, build orchestration and publication |
| `deploy/` | Application-side Compose and Kubernetes examples; no proxy or identity service |
| `docs/`, `.agents/skills/dsh-maintainer/` | Operator guides and repository maintenance rules, separate from user skills |

`docker/plugins` is a checkout symlink to `../plugins`. It lets both runtime
manifests resolve `file:../../plugins/forward-auth` without copying plugin code.
The build context is always the repository root. `node scripts/verify.mjs` and
`node scripts/smoke.mjs IMAGE ...` are the public checks; only selected build
and startup scripts are installed in `/opt/dsh/scripts/`.

## What changes at startup

Both images run as `1000:1000` with a read-only root. The image keeps an
immutable runtime and seed under `/opt/dsh`. The entrypoint prepares a writable
profile under `/data/dsh` and starts one process bound to one private IP. It
never downloads dependencies at boot. An ordinary restart is not a reset.

Keep `/data` and `/workspace` together as a recovery set, separate from cache,
logs and migration copies. See [state and backup](data-layout.md) and
[upgrades](operations.md#upgrade-and-migration). For the exact image payload
and the Tavern source archive, see [build](build.md) and
[corresponding source](source-build.md).
