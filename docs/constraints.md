# Operating constraints

These are the invariants behind the images and deployment examples. Relaxing one
requires an explicit design review, tests and updated pins.

## Compatibility

- Both images use DSH `0.4.0-rc.1`. This release candidate and the Tavern
  `3.7-preview.98203e50` snapshot are not audited or assured for production.
- `versions.json` selects the shared DSH line. Each image has an independent
  Dockerfile, runtime, profile and release. Web's initial plugins are pinned,
  but its runtime and profile dependency trees are resolved during the build.
- Tavern pins a reviewed, compatible `main` commit, not the `v3.7` tag. Its
  runtime and profile locks are committed. Review the upstream CLI, Node and
  sidebar policy, exact source hashes, affected locks and release metadata
  together. A version-only bump is incomplete.

See [Upstream patches](patches.md) for the update sequence.

## Security boundary

- The native DSH listener is never exposed directly. A verified edge terminates
  public TLS and authenticates every HTTP request and WebSocket upgrade.
- `@soulwhisper/dsh-forward-auth` is a **trusted-edge header gate**, not an OIDC
  client. From the first request it checks the real TCP peer CIDR and exactly
  one allowlisted subject header. Its `connection.authentication` provider
  returns an owner `Peer` only for verified requests.
- The edge must remove client-supplied identity headers, set exactly one stable
  subject header, preserve public Host/Origin and be the only allowed peer.
  For HTTPS password access, Caddy `basic_auth` must strip `Authorization` and
  set `X-Dsh-User` to `{http.auth.user.id}`. The same gate remains mandatory.
- All admitted subjects are one shared DSH owner. They share sessions, files,
  credentials, tools and model access. This is not multi-user isolation.
- Missing, unloaded or failed forward-auth denies application routes. It must
  never fall back to an unguarded listener. There is no local password or
  bootstrap admin.
- There is no browser DSH login, native cookie exchange, launch-token or QR
  fallback. The gate rejects the upstream launch-token URL.

A working login does not prove the agent sandbox, model providers, plugins or
backups are safe. Test those independently.

## Runtime and packaging

- Startup installs nothing. Build tools and pnpm remain in the image only for
  explicitly approved plugin operations by the owner.
- Runtime and seed paths under `/opt` are immutable. Writable durable state is
  `/data` (including `/data/dsh`, `/data/home` and `/data/memory`) plus
  `/workspace`. The other writable roots, `/cache`, `/logs`, `/backups` and
  `/tmp`, are not recovery data. See [State and backup](data-layout.md).
- One DSH process writes a home. Never attach two live writers to one home, even
  on a shared RWX volume.
- `/tmp` may be `noexec`. Native addons load from the immutable image with
  `NARB_DISABLE_NATIVE_CACHE=1`; do not rely on executable temporary files.
- The final images contain no Chromium, GUI, X11, VNC, TCP relay, local password
  database or replacement mux server.

## Deployment

- Bind `DSH_HOST` to one concrete container/Pod IP. Service VIPs, wildcard
  addresses and `0.0.0.0`/`::` are rejected.
- On Kubernetes, use one StatefulSet replica with RWO `/data` and `/workspace`
  claims. DSH does not support active-active replicas or hot failover.
- Pin an inspected image digest. Do not use `latest`, branch publication or a
  mutable tag as the production identity.
- No secret belongs in a build argument, image layer, committed `.env` or issue.
- Backups contain credentials, attachments and conversations. Encrypt them and
  restrict access. A `/backups` rollback copy is not an independent backup.

## Licensing

Original distribution code is Apache-2.0. Upstream MIT notices are preserved.
Tavern is AGPL-3.0-only, and its complete modified source plus build recipe must
remain available through the authenticated source route. See
[Licensing](regulations.md).
