# DeepSeek Harness Containers

English | [简体中文](README.zh-CN.md) · [Documentation](docs/index.md) · [Releases](https://github.com/soulwhisper/dsh-containers/releases)

Run [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) in a browser behind your own HTTPS proxy. Choose **Web** for a configurable agent workspace or **Tavern** for the native Tavern experience. You can use a password at the proxy without running an identity provider.

> [!WARNING]
> One instance has **one shared owner**. Everyone admitted can use the same sessions, files, tools and model credentials. Run separate instances for people who should not share that access. Never expose DSH port `3080` directly.

## Choose an image

| Image under `ghcr.io/soulwhisper/` | Version in this checkout | What the instance owns |
| --- | --- | --- |
| [dsh-web](docker/web/) | `0.4.0-rc.1-r1` | Market, removable [Web plugins](docker/web/profile/bundles.json), persistent Mnemon memory and optional Caveman/RTK skills |
| [dsh-tavern](docker/tavern/) | `3.7-preview.98203e50` | A pinned Tavern workspace with manager-protected bundles, including the asset library, stage and TTS |

Both use DSH `0.4.0-rc.1`. Tavern tracks the newest **reviewed, compatible** commit on [upstream main](https://github.com/flizzywine/dsh-tavern/commit/98203e5019c03c1979842134d690c01fd9fdee23), not the `v3.7` release. The build fetches the full SHA, never a moving branch. These are preview inputs, not a security audit or proof of publication.

The images release separately for native `linux/amd64` and `linux/arm64`. Check the release notes and deploy the verified `ghcr.io/soulwhisper/dsh-<target>@sha256:<index-digest>`. There is no `latest` image.

## Run behind HTTPS

1. **Choose an edge.** For a password, use [Caddy `basic_auth`](docs/forward-auth.md#caddy-basic_auth-as-an-edge). For SSO or MFA, use [Authentik or Authelia](docs/forward-auth.md#edge-examples). Authenticate every HTTP request and WebSocket upgrade, remove client credentials and overwrite the identity header.
2. **Configure the application.** Follow the [Compose or Kubernetes guide](docs/deploy.md). Bind to one private container or Pod IP. Allow only the proxy to connect and set the trusted CIDR to its actual TCP peer address. Missing proof denies access; there is no DSH password, launch-token or QR fallback.
3. **Give each instance its own storage.** Run as `1000:1000` with a read-only root. Keep one writer per home. Snapshot `/data` and `/workspace` together, including `/data/memory`, and encrypt the backup. `/cache`, `/logs`, `/backups` and `/tmp` are not recovery data.
4. **Verify access.** Check [local readiness](docs/forward-auth.md#readiness), then open the clean HTTPS URL and verify that an authenticated WebSocket connects. Configure model credentials separately. Session-log upload and automatic credential onboarding are off by default.

Before changing an existing installation, read [upgrade and rollback](docs/operations.md) and [state layout](docs/data-layout.md). A new image does not roll back a migrated home.

## Build and maintain

Build from the repository root using [Web's Dockerfile](docker/web/Dockerfile) or [Tavern's Dockerfile](docker/tavern/Dockerfile). Each recipe owns its runtime and profile. Only Tavern commits both locks; for Web, the published digest identifies the resolved dependency tree.

See [architecture and repository map](docs/architecture.md), [build and release](docs/build.md) and [upstream patches](docs/patches.md). The PR gate runs native image and browser tests for image inputs. It never publishes a branch build.

## License and source

Original distribution code is [Apache-2.0](LICENSE). Retain the upstream notices in [NOTICE](NOTICE). Tavern is **AGPL-3.0-only**. Keep its authenticated `/distribution/source.tar.gz` download visible to users. See [corresponding source](docs/source-build.md) and [licensing](docs/regulations.md).
