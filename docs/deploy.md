# Deployment

Choose one image and one [HTTPS authentication method](forward-auth.md).
The examples configure only the application. Supply the edge, TLS, private
network, DNS and model credentials separately. Neither image needs a public
host port, an identity-provider client secret or a local DSH password.

## Before you deploy

1. Find the selected version in the [published releases](https://github.com/soulwhisper/dsh-containers/releases).
   The example tags describe the checkout, not registry availability. If no
   release exists, stop here. Both products use preview software.
2. Set `IMAGE` to the release's versioned GHCR image and inspect the index:

   ```bash
   docker buildx imagetools inspect "${IMAGE:?Set IMAGE to the published image and tag}"
   ```

   Check the top-level digest against the release notes and confirm both
   `linux/amd64` and `linux/arm64` are present. Use the **index** reference
   `ghcr.io/soulwhisper/dsh-<target>@sha256:<digest>` below, not a mutable tag
   or a single-platform manifest.
3. Restrict backend port `3080` to the proxy. It must authenticate HTTP and
   WebSocket upgrades, overwrite the identity header and preserve Host and
   Origin. Configure either [Caddy password access](forward-auth.md#caddy-basic_auth-as-an-edge)
   or [SSO](forward-auth.md#edge-examples). Verify the TCP peer the application
   sees; a forwarded client IP is not proof of proxy identity.
4. Give each instance separate storage writable by `1000:1000`. Plan encrypted,
   consistent [backups of `/data` and `/workspace`](data-layout.md), including
   Mnemon memory under `/data/memory`. Keep the prior digest and snapshots for
   [rollback](operations.md#rollback). Never attach two writers to one home.

## Docker Compose

From the repository root, create the private network if it does not already
exist. Attach your verified proxy at `172.30.80.2` or adjust the addresses and
trusted CIDRs to your network.

```bash
docker network create --subnet 172.30.80.0/24 dsh-private
cp deploy/docker/.env.example deploy/docker/.env
```

Edit the private `.env` **before starting**. Set the selected image to its
verified digest reference and use the matching row for the proxy upstream.

| Service | Image variable | Public URL and identity inputs | Private upstream |
| --- | --- | --- | --- |
| Web | `DSH_WEB_IMAGE` | `DSH_PUBLIC_URL`, `DSH_TRUSTED_HOST`, `DSH_FORWARD_AUTH_*` | `172.30.80.3:3080` |
| Tavern | `DSH_TAVERN_IMAGE` | `DSH_TAVERN_PUBLIC_URL`, `DSH_TAVERN_TRUSTED_HOST`, `DSH_TAVERN_FORWARD_AUTH_*` | `172.30.80.4:3080` |

For Caddy, set the selected `*_FORWARD_AUTH_HEADER` to `X-Dsh-User` and
`*_FORWARD_AUTH_ALLOWED_SUBJECTS` to the authenticated username. Configure the
password verifier only at Caddy. For an IdP, use its verified header and stable
identifier. Compose maps both sets of variables to the same in-container
[configuration](forward-auth.md#configuration), including `DSH_TRUSTED_HOSTS`.

Start only the selected service:

```bash
# Web
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml up -d web
# Or Tavern
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml --profile tavern up -d tavern
```

The services have distinct named volumes for `/data`, `/workspace`, `/cache`,
`/logs` and `/backups`, plus scratch space at `/tmp`. No host port is published.

## Kubernetes

`deploy/kubernetes/dsh-web.yaml` is a Web-only, single-replica StatefulSet
with separate `/data` and `/workspace` PVCs. Replace the example image tag with
the verified digest. Set the public URL, trusted hosts and identity header.
Provision the `dsh` namespace and `dsh-web-forward-auth` Secret through your
secret manager with keys `allowed-subjects` and `trusted-proxy-cidrs`.

Enforce a network policy allowing only the verified proxy to reach port `3080`.
The example cannot infer your edge namespace. Keep `DSH_HOST` bound to the Pod
IP through the downward API, not a Service VIP or wildcard. A shared RWX volume
or a disruption budget cannot provide leader election or live-session handoff.

The example uses size-limited `emptyDir` volumes for cache, logs and migration
copies. They survive a container restart in the same Pod, not Pod replacement.
Use durable volumes for logs you need to retain. Size `/backups` for one copy
of `/data/dsh` excluding cache and logs. It is not an independent backup.

The image prepares `/data/dsh` itself. Do not add a seed init container or
mount skill directories below HOME. Register `/workspace` as the workspace.
For additional read-only skills, mount a directory outside HOME and set
`DSH_SKILL_DIRS`. See [workspace and HOME](data-layout.md#workspace-and-home).

## Profile config mounts

To supply optional MCP servers, model endpoints or UI defaults, mount a reviewed
patch read-only at `/data/dsh/cordis.patch.yml`. Use a Secret for credentials,
not a ConfigMap. The materializer leaves an injected read-only patch unchanged,
even during migration. Remove obsolete authentication rows from the external
patch yourself. Owner settings remain in the writable profile.

`deploy/docker/cordis.patch.mcp.example.yml` illustrates three optional MCP
endpoints. Neither deployment enables them by default. Select only the services
you need, replace the example hosts and inject credentials privately. Use TLS
or a protected internal transport.

## Readiness

Run the in-container probe, for example:

```bash
kubectl -n dsh exec dsh-web-0 -- node /opt/dsh/scripts/readiness.mjs
```

Then [verify edge challenges and authenticated WebSockets](forward-auth.md#readiness).
For Tavern, also link `/distribution/source.tar.gz` from a user-visible page
and confirm authenticated users can download [corresponding source](source-build.md).

## Backend TLS

If the proxy-to-DSH connection crosses an untrusted network, encrypt that hop.
Mount the certificate and key read-only and readable by UID `1000`, set both
`DSH_TLS_CERT` and `DSH_TLS_KEY`, and make the proxy verify the backend.
`DSH_PUBLIC_URL` alone does not enable TLS. Browser authentication still ends
at the HTTPS edge.
