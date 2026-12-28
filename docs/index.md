# DeepSeek Harness Containers

Choose **Web** for a configurable agent workspace with removable plugins, or
**Tavern** for the upstream Tavern interface and its managed native bundles.
Each is a standalone OCI image. Neither needs the other to build or run.

!!! warning "One owner per instance"
    All users admitted to one instance share its sessions, files, tools and model
    credentials. Use separate instances and volumes for separate trust groups.
    Do not expose port `3080` to browsers or the public network.

## Deploy an instance

1. Check the [image and release policy](architecture.md#images-and-profiles).
   The repository describes preview builds. Confirm the actual index digest in
   [Releases](https://github.com/soulwhisper/dsh-containers/releases).
2. Choose [HTTPS password access](forward-auth.md#caddy-basic_auth-as-an-edge)
   or [SSO through a verified edge](forward-auth.md#edge-examples). The same
   required gate protects HTTP, WebSockets and the Tavern source download.
3. Follow the [Compose or Kubernetes guide](deploy.md). Plan the
   [state volumes and backup](data-layout.md) before first boot.
4. Check [readiness and access](forward-auth.md#readiness), then configure
   [model and privacy settings](operations.md#distribution-defaults).

## Operate and maintain

| Task | Guide |
| --- | --- |
| Diagnose a denial or failed first request | [Authentication status and hints](forward-auth.md#status-logs) |
| Change a plugin, migrate, restore or roll back | [Operations](operations.md) |
| Connect a browser without shipping a desktop | [Host browser](browser.md) |
| Locate an input or understand the trust boundary | [Architecture](architecture.md) and [operating constraints](constraints.md) |
| Update Web plugins or a compatible Tavern commit | [Build and release](build.md) and [upstream patches](patches.md) |
| Rebuild or redistribute Tavern | [Corresponding source](source-build.md) and [licensing](regulations.md) |
