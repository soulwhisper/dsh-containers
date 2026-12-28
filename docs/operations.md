# Operations

This page covers the normal lifecycle: first boot, upgrade, rollback, backup,
readiness and plugin changes. The authoritative path table is in
[State and backup](data-layout.md).

## Lifecycle at a glance

| Task | Short version |
| --- | --- |
| First boot | Set `DSH_HOST` and the three forward-auth variables, then start one process |
| Upgrade | Stop the old instance, snapshot `/data` and `/workspace`, start the new pinned digest |
| State migration | Start once with `DSH_STATE_MIGRATION=apply` when the marker requires it |
| Rollback | Restore both snapshots, restore the previous edge/TLS config, run the old digest |
| Backup | Capture `/data` (including `/data/memory`) and `/workspace` at one consistent point |
| Readiness | Run `node /opt/dsh/scripts/readiness.mjs` inside the container or Pod |

## First boot

The entrypoint requires `DSH_HOST`, a concrete container/Pod IP. The plugin
requires:

- `DSH_FORWARD_AUTH_HEADER`
- `DSH_FORWARD_AUTH_ALLOWED_SUBJECTS`
- `DSH_FORWARD_AUTH_TRUSTED_PROXY_CIDRS`

Missing or invalid values make the plugin log `state=broken` and deny
application routes. The entrypoint creates the declared persistent, cache, log
and rollback roots, materializes `/data/dsh`, links DSH's cache and logs to their
dedicated roots, and starts one DSH process.

Fresh state is seeded once. The marker `/data/dsh/.distribution-state.json`
records schema, distribution and profile. Existing state from another
version/profile or an unrecognized layout is refused unless you explicitly set
`DSH_STATE_MIGRATION=apply`.

!!! danger "One writer per home"
    Do not run two DSH processes against one home, even if a shared volume claims
    support RWX. DSH has per-session file locking, not a home-wide leader or
    live session handoff.

## Distribution defaults

The distribution bundle sets privacy defaults for both Web and Tavern. They
are bundle defaults: the active profile's own `cordis.patch.yml` is applied
afterwards and may override them.

- **Official-model Session-log upload is off by default.** The
  `session-log-deepseek` plugin remains loaded, but
  `session-log-deepseek/dsh_session_log` is not contributed to official
  DeepSeek API requests while `enabled` is `false`. Enable it in **Settings →
  General → Upload Session Log when using the official model API** if you want
  the upload; the switch persists an override in the active profile.
- **Model credential onboarding is opt-in by default.** API-key providers and
  model settings remain available. This is separate from the HTTPS edge:
  both IdP and Caddy password access require the same forward-auth gate.
- **Skill roots are native by default.** The preset providers discover
  `<workspace>/.dsh/skills`, `<workspace>/.agents/skills`, `$DSH_HOME/skills`
  and `$DSH_AGENTS_HOME/skills`. `DSH_SKILL_DIRS` is optional and adds extra
  roots only; it is not set by default and does not replace the native roots.
  Set it to a comma-separated list (for example `/skills` for a read-only
  ConfigMap, or `/workspace/.agent/skills` for a live root) only when needed.
  The extra provider stays disabled while the variable is empty. Bundled skills
  remain under `$DSH_HOME/skills`; do not move or duplicate them.

To override the defaults, add rows to the active profile's
`cordis.patch.yml`. A patch replaces the targeted row's whole `config`, so
restate every key the row owns:

```yaml
- id: session-log-deepseek
  name: '@deepseek-ai/dsh-session-log-deepseek'
  config:
    enabled: true
```

Do not add conflicting rows to the launcher `--patch` overlay
(`/opt/dsh/profiles/distribution.patch.yml`); the launcher has the highest
precedence and can make the Settings switch read-only.

## Upgrade and migration

Before migrating:

1. Stop the old instance. Keep the old image digest and edge/TLS configuration.
2. Snapshot/export `/data` and `/workspace` together; encrypt the result. The
   cache/log/rollback roots are not part of this snapshot.
3. For the old `/home/node/.dsh` layout, mount the old backup read-only or set
   `DSH_LEGACY_HOME`; mount the new writable `/data` separately. Migration copies
   the legacy home and never deletes the source.
4. Start the new pinned image with `DSH_STATE_MIGRATION=apply` exactly once.
5. Check `/data/dsh/.distribution-state.json`, the readiness command and a real
   authenticated request.

The migration creates a local rollback copy under `DSH_BACKUP_ROOT`
(`/backups/<timestamp>` in the image) and excludes `$DSH_HOME/cache` and
`$DSH_HOME/logs`. That copy is **not** an independent backup or atomic snapshot.
It is a convenience for immediate rollback while the migration is supervised.
Treat it as best-effort: the snapshot from step 2 is the authoritative rollback
path. Upgrades remain manual and supervised.

Migration merges the existing profile. It does not uninstall extra Tavern
packages or turn an existing profile into a clean seed. To start with only the
native Tavern bundles, use fresh volumes and retain the old volumes offline.
Sessions, credentials and Tavern data on the old volumes do not transfer
automatically.

If migration fails, do not start DSH or retry blindly. Restore the pre-upgrade
`/data` and `/workspace` snapshots into separate volumes. Do not attach the old
image to already migrated data.

## Recovering from profile or mount damage

The image is immutable; durable state is not. Restarting or re-pulling the same
image with the same `/data` volume does **not** reset profiles, locks or
overrides. Choose the narrowest recovery that keeps the data you need.

| Symptom | Recovery | Data impact |
| --- | --- | --- |
| `/opt/dsh` runtime, seed or `distribution.patch.yml` is shadowed by a volume | Inspect the container/Pod mounts; remove the incorrect mount and recreate. Never mount over `/opt/dsh`. | None |
| Wrong `/data` volume is mounted | Stop the instance and attach the matching `/data` and `/workspace` volumes. | An empty volume seeds a new home. It does not erase the original volume. |
| Profile or `pnpm-workspace.yaml` was edited, or forward-auth was removed with `dsh plugin` | Restore `/data` and `/workspace` from a pre-change snapshot. Tavern may restore its managed manifest on restart; Web does not, so do not rely on a same-image restart. | None with snapshot; deleting `/data/dsh` loses sessions, credentials and Tavern data |
| Only the profile directory is deleted | Web does not rebuild a missing profile on a normal restart. Restore the matching snapshots. | A new home will not recover existing sessions or credentials. |
| A new image requires a state migration | Start the new digest once with `DSH_STATE_MIGRATION=apply` after stopping the old instance and snapshotting `/data` and `/workspace`. | None with snapshot; migration makes a local rollback copy under `/backups` |
| Readiness fails or all routes return 503 after plugin changes | Check the active profile for `@soulwhisper/dsh-forward-auth`; the gate fails closed when it is absent. Restore state as above. | Depends on recovery |

`/backups` is a local migration rollback copy, not an independent backup.
`docker compose down` keeps named volumes; `down -v` deletes them and forces a
fresh seed. A Kubernetes PVC behaves the same way: recreating the Pod with the
same claim preserves state; deleting or replacing the claim does not.

## Rollback

1. Stop the failed/new instance.
2. Restore the pre-upgrade `/data` and `/workspace` snapshots.
3. Restore the previous edge/proxy/TLS settings.
4. Run the previous pinned image digest.
5. Verify credentials, sessions and a workspace file in a disposable instance
   before reopening access.

The old `dsh-ui-auth` private model keys were encrypted with the old local
password. Export or re-enter them deliberately before retiring the old instance;
the forward-auth plugin has no local password and cannot decrypt them.

## Backup and restore

Capture `/data/dsh`, `/data/home`, `/data/memory` and `/workspace` together.
Exclude `/cache`, `/logs`, `/backups` and `/tmp`. Encrypt the backup and restore
all four roots together. Use a consistent snapshot or stop DSH before tar/rsync. See
[State and backup](data-layout.md) for the full table and capacity guidance.

!!! warning "Backups are sensitive"
    Backups contain credentials, attachments and conversations. Never upload raw
    archives, cookies or startup reports to an issue or pull request.

## Logs and cache

DSH's hard-coded `$DSH_HOME/logs` and `$DSH_HOME/cache` are symlinks to `/logs`
and `/cache/dsh`. Logs are sensitive and non-authoritative; the cache is
rebuildable. The entrypoint moves an old real directory once under a
`legacy-*` name rather than merging cache contents. Inspect and delete legacy
cache after confirming the new instance boots; retain logs only under your
sensitive-data policy.

`/logs` and `/backups` are separate from `/data` so a full `/data` snapshot does
not silently include diagnostics or rollback credentials. An `emptyDir`
survives a container restart in the same Pod, but not removal or replacement of
the Pod. Retain any required logs separately.

## Readiness and health

Readiness is local-only:

```bash
node /opt/dsh/scripts/readiness.mjs
```

It connects to `/tmp/dsh-forward-auth-ready.sock` and succeeds only after the
startup audit and while the mandatory gate is active. There is no anonymous HTTP
health endpoint. Readiness does not test the IdP, model provider, database, edge
or agent sandbox.

## Plugin updates

- **Web:** the initial plugins in `docker/web/profile/bundles.json` are writable
  profile packages. Update or remove them with the native manager. A normal
  restart preserves removal; an explicit profile migration can add seed packages
  again. Market is a runtime link, not a writable package. Its profile entry
  can be removed without deleting the image's copy.
- **Mnemon:** the plugin can update independently of `/usr/local/bin/mnemon`.
  The CLI is image-owned. Its update check cannot write the read-only image.
  Back up `/data/memory` independently of the plugin package.
- **Tavern:** the native bundle set belongs to the pinned workspace. Startup
  restores managed entries and links. Update the image rather than running
  `dsh plugin add` for Tavern core.
- **Both images:** DSH, forward-auth and the admission patches change only
  through a reviewed image build. Do not remove or replace the required gate.

Changing an image tag does not approve a state migration, update a community
plugin or prove compatibility. Startup installs nothing.

## Source offer

The authenticated `/distribution/source.tar.gz` route must remain visibly
available to users. The image does not inject a source notice into the Tavern UI;
link the authenticated route from the deployment UI or operator documentation.
See [Licensing](regulations.md) and [Corresponding source](source-build.md).
