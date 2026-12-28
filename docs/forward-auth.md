# Authentication

Choose where people log in: [Caddy over HTTPS](#caddy-basic_auth-as-an-edge)
for a password, or an [identity provider](#edge-examples) for SSO and MFA.
Both images always require `@soulwhisper/dsh-forward-auth`. There is no
configuration switch to bypass it and no second login database inside DSH.

!!! warning "Single owner"
    All allowed subjects share the same sessions, tools, files and model
    credentials. A longer allowlist does not create separate DSH accounts.
    Use a separate instance and storage for each independent owner.

## Configuration

The proxy must authenticate every HTTP request and WebSocket upgrade. Remove
client-supplied identity and authorization headers, inject exactly one trusted
subject, preserve public Host and Origin, and forward upgrades. Allow only the
proxy to reach the private listener. Never trust all clients on a shared bridge
just because the proxy is on it.

| Variable | How to choose it |
| --- | --- |
| `DSH_FORWARD_AUTH_HEADER` | Required. The single header **sent by the proxy** after authentication, not the browser's password header. |
| `DSH_FORWARD_AUTH_ALLOWED_SUBJECTS` | Required. Comma-separated, stable owner identifiers. Use the exact authenticated username or UID, not a display name. |
| `DSH_FORWARD_AUTH_TRUSTED_PROXY_CIDRS` | Required. Actual proxy TCP peers as explicit CIDRs. Prefer a single `/32` or `/128`. `X-Forwarded-For` does not establish trust. |
| `DSH_FORWARD_AUTH_MAX_CONNECTION_SECONDS` | Optional. Maximum lifetime of an admitted WebSocket, in seconds. Defaults to `900`; reconnects must authenticate again. |

Set `DSH_PUBLIC_URL` to the external HTTPS URL and `DSH_TRUSTED_HOSTS` to the
public authority, including the port when nonstandard. `DSH_HOST` is a different
value: the concrete private IP of the application container or Pod.

## Caddy basic_auth as an edge

Use Caddy 2.8 or newer for `basic_auth`. Generate the bcrypt hash interactively
with `caddy hash-password` and supply it to **Caddy only** as
`DSH_PASSWORD_HASH` through a protected runtime environment file. Do not put
the plaintext password, the verifier or Cloudflare credentials in the image,
application environment or repository.

This example assumes Caddy has `172.30.80.2` on the private Compose network,
Web listens on `172.30.80.3`, and the owner signs in as `owner`:

```caddyfile
dsh.example.net {
    basic_auth {
        owner {$DSH_PASSWORD_HASH}
    }
    reverse_proxy 172.30.80.3:3080 {
        header_up -Authorization
        header_up -X-Authentik-*
        header_up -Remote-User
        header_up X-Dsh-User {http.auth.user.id}
    }
}
```

Set these values on the **application** side:

```text
DSH_HOST=172.30.80.3
DSH_PUBLIC_URL=https://dsh.example.net
DSH_TRUSTED_HOSTS=dsh.example.net
DSH_FORWARD_AUTH_HEADER=X-Dsh-User
DSH_FORWARD_AUTH_ALLOWED_SUBJECTS=owner
DSH_FORWARD_AUTH_TRUSTED_PROXY_CIDRS=172.30.80.2/32
```

For Tavern use its own hostname and backend (`172.30.80.4` in the example).
The [Compose file](deploy.md#docker-compose) maps `DSH_TAVERN_*` inputs to
these same container variables. When Caddy runs on the host, the TCP peer may
be the bridge gateway. Restrict which host processes can connect to the backend;
a gateway address alone cannot distinguish Caddy from another local process.

## Edge examples

| Edge | `DSH_FORWARD_AUTH_HEADER` | Allowlist entry |
| --- | --- | --- |
| Authentik | `x-authentik-uid` | Stable UID returned by the outpost |
| Authelia | `Remote-User` | Stable username from the authorization response |

Check the actual authorization response before choosing a header. The proxy
must overwrite, not append to, anything supplied by the client. An identity
provider outage must prevent access, not pass through an anonymous request.
The image does not perform OIDC discovery or need an IdP client secret.

## What the gate checks

The patched Host runs the gate before HTTP request hooks, route dispatch and
WebSocket upgrades. It rejects untrusted peers, missing or duplicate identity,
malformed subjects, duplicate Host/Origin/Cookie headers and every `token`
query parameter. This includes assets, the native manager and the authenticated
Tavern source archive. A valid browser cookie cannot substitute for edge proof.

The native `connection.authentication` provider recognizes only the verified
headers **and** matching socket. It returns the instance's owner `Peer` without
issuing a browser credential. Host and Origin checks still apply. For a
cross-site link to `/`, only the `Sec-Fetch-Site` check for a top-level
`GET`/`HEAD` document navigation is relaxed. Cross-site API requests, `POST`
and upgrades do not receive that exception.

## Status logs

Use `state` and `reason` to decide what to inspect. The gate reports fixed
categories and suppresses repeated denials. It does not log the supplied
subject, password, cookie or token. Treat other container logs as sensitive.

| Observation | What to check |
| --- | --- |
| `waiting-for-edge` or `ready` | No verified request has been seen yet. Use the clean public HTTPS URL, not a launcher URL. |
| `active` | A verified request reached DSH. This is not a continuous check of the identity provider. |
| `degraded` | A request was denied after earlier success. Inspect its reason; the next verified request reports recovery. |
| `missing-identity` / `duplicate-identity` | Check the configured header on both HTTP and WebSocket upstream requests. Set it once, after authentication. |
| `unknown-subject` / `invalid-subject` | Compare the stable identifier with the allowlist without printing it into logs. |
| `untrusted-peer` | Check the actual TCP source after proxying or NAT. Do not widen the CIDR to the client network. |
| `native-fence` | Compare the public authority, Host and Origin with the configured URL and trusted hosts. |
| `upstream-token` | Remove the token query parameter; native login and QR pairing are disabled. |
| `broken` | Check the reason: configuration, native or source contract, gate registration or readiness. Restore the reviewed image and profile rather than bypassing the gate. |

## Readiness

Run this inside the application container or Pod:

```bash
node /opt/dsh/scripts/readiness.mjs
```

It checks `/tmp/dsh-forward-auth-ready.sock` after the startup audit, while
the gate is registered and the Host is bound. It does **not** test external
TLS, login, model access or the agent sandbox. There is no anonymous HTTP
health endpoint.

Verify the public URL separately. With Caddy, missing and incorrect passwords
must return `401` even with a forged subject header. With SSO, an unauthenticated
request must be challenged or redirected by the edge. After login, confirm the
page loads and the WebSocket upgrades (`101`). A `403` from the gate means the
request was rejected. A missing or failed gate denies dispatch (`503`).
