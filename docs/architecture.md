# Architecture

This page explains what is inside each image, how a request crosses the trust
boundary, and which repository changes are allowed to affect which upstream.

## Images and profiles

| Image | Release tag | Profile | Purpose |
| --- | --- | --- | --- |
| `ghcr.io/soulwhisper/dsh-web:0.4.0-rc.1-r1` | `web-0.4.0-rc.1-r1` | DSH Web RC, `dshmarket`, `dsh-context`, `dsh-mnemon`, automation/IM/sidebar/SSH/session-manager, required forward-auth | General DSH Web with owner-approved community plugins |
| `ghcr.io/soulwhisper/dsh-tavern:3.7-preview.98203e50` | `tavern-3.7-preview.98203e50` | Custom Tavern workspace, required forward-auth, native bundles including `dsh-tavern-tts` | Dedicated Tavern preview instance |

Both images use DSH `0.4.0-rc.1`, Node 24.24.0/glibc, UID/GID `1000:1000`, `tini`, a read-only root
filesystem, and a native DSH listener on port `3080`. They are built natively for
`linux/amd64` and `linux/arm64`; there is no QEMU path. Each final image has its
own Dockerfile (`web.Dockerfile` / `tavern.Dockerfile`), own runtime closure and
own final application base; the two recipes do not inherit one another.

The Tavern image additionally retains the complete modified Tavern source at
`/opt/apps/dsh-tavern` and an authenticated corresponding-source archive at
`/opt/dsh/source/tavern.tar.gz`. The archive contains Tavern source plus the
distribution build inputs, not installed dependencies or user data. See
[Corresponding source](source-build.md).

## Trust path

```mermaid
flowchart LR
    B[Browser] -->|HTTPS| E[Verified edge<br/>IdP or Caddy basic_auth]
    E -->|preserved Host and Origin<br/>exactly one subject header| D[DSH native listener]
    D --> G[forward-auth required gate]
    G --> R[DSH routes, assets,<br/>source download and manager]
    G -->|verified request| P[connection.authentication]
    P -->|owner Peer| S[Sessions, files,<br/>credentials, models]
```

The edge performs authentication and access policy. It can use an IdP for
OAuth/OIDC, MFA and session validation, or Caddy `basic_auth` over HTTPS for
password access. It must remove client-supplied identity headers and inject
exactly one configured subject header. Caddy strips `Authorization` and sets
`X-Dsh-User` to `{http.auth.user.id}`.

The local plugin enforces the real TCP peer CIDR and subject allowlist from the
first HTTP request and on every WebSocket upgrade. It covers static assets,
source downloads and the native manager. Its `connection.authentication`
provider returns an owner `Peer` only for the request verified by the gate.
There is no browser DSH login, cookie exchange, launch-token or QR fallback.

The gate is mandatory. If the plugin is missing, unloaded or fails validation,
the Host has no unguarded route. The edge must still restrict network reachability
to the listener; the CIDR allowlist is a second layer, not a replacement for
network policy. See [Authentication](forward-auth.md).

## Repository boundaries

The repository is deliberately split so an upstream break stays local to one
surface.

| Path | Owns | A break stays local to |
| --- | --- | --- |
| `patches/dsh/` | Host gate, startup audit, manager policy | DSH host/manager/app-boot files and exact anchors |
| `patches/market/` | Market-to-native-manager bridge | dshmarket artifact and one anchor |
| `patches/tavern/` | Tavern route/theme verification and upstream installer font helper | Tavern route/theme sources; route and theme hashes |
| `plugins/forward-auth/` | Required header gate, notices, owner `Peer` provider | This package's API contract and DSH `connection.authentication` |
| `docker/` | Independent Web/Tavern Dockerfiles, runtime closures and profile workspaces; only Tavern has a committed lock | Build graph, Node/native ABI, pnpm lock format |
| `scripts/` | Build, state migration, readiness and verification | Maintenance tooling; not a separate runtime |
| `test/` | Behavioral and packaging regressions | Test harness only |
| `docs/` | Durable contracts, plans and source/license text | Documentation and compliance wording |
| `deploy/` | Compose/Kubernetes application examples | Example topology; the real edge and IdP remain external |
| `.github/` | CI, release, labels and review policy | Automation permissions and release route |

The Docker build context is the repository root, but final images receive only
the explicit `distribution-source` payload. Test, smoke, deploy, CI and general
documentation trees are not copied into either image.

## Filesystem map

| Area | Examples | Nature |
| --- | --- | --- |
| Immutable image | `/opt/dsh/runtime`, `/opt/dsh/seed`, `/opt/dsh/profiles`, `/opt/apps/dsh-tavern`, `/opt/dsh/source` | Read-only, replaced by image |
| Durable DSH state | `/data/dsh` profiles, sessions, storages, attachments, credentials | Back up encrypted |
| Durable home | `/data/home` HOME, XDG config/data, pnpm home | Back up |
| Durable memory | `/data/memory` (`mnemon`, MEMORY.md) | Back up encrypted |
| Durable projects | `/workspace` | Back up consistently with DSH state |
| Rebuildable cache | `/cache` and `$DSH_HOME/cache` symlink | May be lost |
| Diagnostics | `/logs` and `$DSH_HOME/logs` symlink | Sensitive, not authoritative |
| Local rollback | `/backups` | Not an independent backup |
| Scratch | `/tmp` | tmpfs, may be `noexec` |

The entrypoint materializes state first, then points DSH's hard-coded
`$DSH_HOME/cache` and `$DSH_HOME/logs` paths at the dedicated volumes. Migration
backups exclude those two subtrees. The authoritative table and backup policy are
in [State and backup](data-layout.md).

## What is intentionally absent

Neither final image contains Chromium, a GUI, X11, VNC, a TCP relay, a local
password database, a bootstrap admin, an OIDC client or a replacement mux server.
Browsers are CI test dependencies only. Browser automation attaches to a host
browser; see [Host browser](browser.md).

## Release identity

Only `web-<distribution>` and `tavern-<version>` tags publish. The tag must match
`versions.json`, point into `main`, and pass native amd64 and arm64 builds plus
final-image smoke. The combine job creates one multi-arch index. There is no
floating `latest` image tag and no branch candidate image. Web plugin/skill inputs
are build-time inputs, not image tags. Deploy the resulting digest, not a mutable
tag. See [Build and release](build.md).
