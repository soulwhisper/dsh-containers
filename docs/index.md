# DeepSeek Harness Containers

An independent, self-packaged [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)
distribution for **one shared owner behind a verified forward-auth edge**. It
ships two OCI images, an independently maintained authentication gate, explicit
state and backup boundaries, and no desktop stack.

!!! warning "Release candidate and preview"
    Both images use the DSH `0.4.0-rc.1` release candidate. Tavern is a
    commit-pinned preview, not upstream `v3.7`. Neither image is audited or
    assured for production.
    A working login does not prove the edge, plugins, model credentials, backups
    or agent sandbox are safe. Never expose the native DSH listener directly.

## Images

| Image | Release tag | Profile |
| --- | --- | --- |
| `ghcr.io/soulwhisper/dsh-web:0.4.0-rc.1-r1` | `web-0.4.0-rc.1-r1` | DSH Web RC + `dshmarket` + `dsh-context` + `dsh-mnemon` + automation/IM/sidebar/SSH/session-manager + required forward-auth |
| `ghcr.io/soulwhisper/dsh-tavern:3.7-preview.98203e50` | `tavern-3.7-preview.98203e50` | Custom Tavern workspace + required forward-auth + native bundles including `dsh-tavern-tts` |

Web images use the distribution revision (`<dsh-version>-rN` when the image
changes without a DSH bump). The Tavern preview identifies its upstream commit.
They release independently, use Node 24.24.0/glibc, run as UID/GID `1000:1000`, bind one concrete
IP on port `3080`, and use a read-only root filesystem. Both are built natively
for `linux/amd64` and `linux/arm64`; there is no QEMU fallback.

## Choose a path

| If you want to… | Read |
| --- | --- |
| Understand the images and trust boundary | [Architecture](architecture.md) |
| Check the rules that must not silently change | [Operating constraints](constraints.md) |
| Configure the edge and identity header | [Authentication](forward-auth.md) |
| Build or change an image | [Build and release](build.md) |
| Understand the exact upstream modifications | [Upstream patches](patches.md) |
| Deploy Compose or Kubernetes | [Deployment](deploy.md) |
| Run upgrades, rollback and backups | [Operations](operations.md) |
| Decide what to back up | [State and backup](data-layout.md) |
| Redistribute or satisfy source obligations | [Licensing](regulations.md) and [Corresponding source](source-build.md) |

## Safety rules

- Authenticate every HTTP request and WebSocket upgrade at a verified HTTPS
  edge, using an IdP or [Caddy `basic_auth`](forward-auth.md#caddy-basic_auth-as-an-edge).
- Remove client-supplied identity headers and inject exactly one configured
  subject header.
- Restrict network reachability to the DSH listener; the peer CIDR check is a
  second layer, not a replacement for network policy.
- Never expose the native listener directly. Both profiles require forward-auth
  from the first request. There is no browser DSH login, native cookie exchange,
  launch-token or QR fallback.
- Keep one live DSH writer per home. Do not scale a StatefulSet to two replicas
  or use shared RWX storage as hot failover.
- Back up `/data/dsh`, `/data/home`, `/data/memory` and `/workspace` together. Backups contain
  credentials, attachments and conversations; encrypt them.

All admitted subjects share one DSH owner and its sessions, files, tools and
model credentials. This is not a multi-user authorization boundary.

## Repository map

| Path | Purpose |
| --- | --- |
| `patches/` | Exact-hash DSH, market and Tavern source modifications |
| `plugins/forward-auth/` | Own trusted-edge authentication plugin |
| `docker/` | Independent Dockerfiles and runtime/profile recipes; only Tavern has committed locks |
| `scripts/`, `test/` | State migration, readiness, verification and regressions |
| `docs/` | Durable operating, build and licensing contracts |
| `deploy/` | Compose and Kubernetes application-side examples |
| `.github/` | PR validation, release, labels and review automation |

The Docker build context is the repository root, but final images receive only
an explicit whitelisted payload. Tests, deploy examples, CI and general docs do
not ship. See [Build and release](build.md).

## Documentation conventions

- Describe checked behavior, not aspirational behavior. Name the image digest or
  commit when a claim depends on a build.
- Security-boundary changes need a matching test and exact pin update.
- Upstream drift belongs in `patches/`, `versions.json` or `docker/`; do not hide
  it in prose.
- Keep this directory English-only. Localized entry READMEs stay at the
  repository root and do not create a second documentation tree.
- Do not commit transient handoff notes. Durable decisions belong in one of the
  pages listed above.
