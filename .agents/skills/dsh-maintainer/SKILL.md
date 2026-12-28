---
name: dsh-maintainer
description: >
  Maintain the independent DSH Web and Tavern images, trusted-edge admission,
  owner-managed state, source archives and release pins. Use for DSH container
  builds, Tavern main compatibility, forward-auth changes, DSH 容器升级、酒馆镜像发布
  or 入口认证排查.
---
# DSH distribution maintenance

Use this repository skill for the two image recipes and their verification.
It is not a user skill. Keep `.agents/` outside the build context. Only
`docker/web/skills/` supplies repository skills to an image.

## Working policy

- Evaluation is read-only. Ask before a design choice with materially different
  outcomes. Keep an approved change on its focused PR; humans review and merge.
- Use GitHub Actions for native image builds and smoke. Never build an image
  locally unless explicitly requested. Do not treat source inspection or a
  prior revision's results as the current gate.
- Treat review comments as leads. Trace the cited behavior before accepting a
  fix, address valid findings and explain invalid or resolved ones with evidence.
- Keep publication and deployment separate from PR work. Humans own release
  decisions. Do not publish branch builds or floating `latest` tags.

## Locate the change

| Input | Responsibility |
| --- | --- |
| `versions.json` | Shared DSH and toolchain pins, separate image versions and release tags |
| `docker/web/` | Web Dockerfile, build-resolved runtime, profile and optional skills |
| `docker/tavern/` | Tavern Dockerfile, runtime and profile with generated locks |
| `docker/distribution.patch.yml` | Shared launcher settings, not owner preferences |
| `plugins/forward-auth/` | Required gate, owner provider, readiness socket and source route |
| `patches/` | Exact-hash Host, manager, boot, Market and Tavern checks |
| `scripts/build/`, `scripts/runtime/` | Seed construction and startup; installed flat under `/opt/dsh/scripts` |
| `scripts/ci/`, `scripts/release/` | Native probes and trusted release tooling, never copied into images |

Keep the repository root as build context. Each recipe has its own runtime
closure and final application stage. Do not introduce a shared Dockerfile,
profile or final stage. Preserve `docker/plugins` as the checkout symlink to
`../plugins` for the runtime's local dependency. Keep `/opt/dsh` and `/opt/apps`
as the immutable roots and `/opt/apps/dsh-tavern` as the Tavern checkout.

## Authentication and state

- Require the gate before HTTP hooks and upgrade routing. Check the TCP peer,
  exactly one allowlisted subject and native Host/Origin checks. The provider
  may return an owner Peer only for the admitted headers and socket. Missing,
  broken or disposed gates must deny. Do not implement a login fallback.
- Support a verified IdP proxy or Caddy HTTPS `basic_auth`. Remove browser
  credentials at the edge. All subjects share one owner. Never log request
  values, launch URLs, model credentials or application logs in test failures.
- Keep manager protections, the first-accept guard and startup audit together.
  No runtime patch repair or row-level UI disables as security controls.
  Preserve opt-in session-log upload and model credential onboarding.
- One writer per home. Keep `/data/memory` durable with `/data` and `/workspace`.
  Preserve user settings, plugin removals and `allowBuilds` on normal starts.
  Existing approvals override seed defaults. Do not delete owner packages during
  migration just because they are absent from the new seed.

## Web changes

- Pin initial profile plugins in `docker/web/profile/bundles.json`. Do not
  commit Web runtime or profile locks. Check `engines.dsh` against the exact
  prerelease before adding any narrow `compatibility.json` exemption.
- Keep `dsh-context` profile-owned, enabled, removable and separate from the
  immutable runtime. Verify its bundle declaration and manager inventory.
  Market and official peers use runtime links. Only `ssh2` and `cpu-features`
  are pre-approved for bundled SSH transport builds.
- Resolve Caveman from the latest GitHub release tag, not `main`. Retain the
  skill frontmatter, license, notice and source record. Verify the RTK OSS
  checksum and license; never bundle the BUSL-linked edition or automatic
  command hooks. A deliberate refresh needs a clean build layer.
- Web's published digest identifies the build-resolved tree. Never copy Web
  tools, skill sources or optional plugins into Tavern.

## Tavern main updates

1. Resolve `flizzywine/dsh-tavern` `refs/heads/main` to a full SHA. Renovate's
   digest is a signal, not an approved update. Use a manual release PR instead
   of editing the bot's branch. Keep the previous pin if the candidate fails.
2. Check `bin/dsh-compatibility.mjs` and `config/dsh-compatibility.json` against
   the shared DSH 0.4 CLI and pinned Node. Keep the CLI runtime; do not select a
   standalone installer default. Verify `hostLinePackages` selects the locked
   sidebar version and upstream patch.
3. Recompute `routesSha256` and `originSha256` from `tavern-plugin/lib/http/`
   (`routes.js`, `request-origin.js`). Check the route anchors, both theme
   hashes and upstream `bin/theme-font-limit.mjs`. Do not weaken the checks.
4. Check the native bundles, including TTS, stage and the asset library.
   Keep mobile and pocket out. The manager protects managed bundles and their
   patch rows; startup restores required entries and links. Keep runtime `sharp`
   available to the linked asset library for SVG and thumbnail decoding.
5. Check `tavern-plugin/packages/dsh-tavern-image-bundled/BUNDLED-VERSION.json`.
   The scene-image installer seeds Tavern data, not the profile dependency list.
   Update `NOTICE` and `scripts/ci/verify-runtime.mjs` together if it changes.
6. Couple the full SHA, `<base>-preview.<short-sha>`, OCI labels, release tag,
   hashes, notices, READMEs, docs and deployment examples. Regenerate affected
   Tavern locks per `docs/source-build.md`; never hand-edit a lock. Leave the
   Web distribution revision alone for a Tavern-only change.
7. Keep the AGPL source archive and authenticated `/distribution/source.tar.gz`
   available. Verify the archive contains the matching build context, not test
   harnesses, Web assets, credentials or user state. Do not inject index markup.

## Verification and delivery

Run the local distribution gate:

```bash
node scripts/verify.mjs
node --test test/*.test.mjs
```

- Track the exact PR head. Keep the required workflow path-unfiltered.
  The detector includes both READMEs, source/licensing pages, `.dockerignore`,
  build, runtime and smoke inputs. For those changes, require both images on
  native amd64 and arm64, final-image smoke and `CI checks passed`.
- For non-image changes, confirm static checks and the detector's intentional
  skip. Check direct field tests when runtimes or patches change. Continue
  independent work while CI runs. Report pending checks as pending.
- Report the PR, revision, checks and any unverified release or state changes.
  After authorized publication verify the multiarch digest and both platforms.
- Only after merge and explicit cleanup approval, fast-forward the base and
  review merged local branches. Never delete remote branches, unmerged work,
  user data or shared caches as routine cleanup.
