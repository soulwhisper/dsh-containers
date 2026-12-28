<!--
Every change lands through a reviewed PR. DSH is a developer preview and
upstream drift is expected: do not merge a version-only bump. Update the
source commit, patch hashes, locks, release tags and docs together.
-->

## Summary

<!-- One or two sentences describing the change. -->

## Changes

<!-- Bullet list. Call out patches, forward-auth behavior, image layout or release tags. -->

-

## Risk

<!-- What can break? Consider fail-open vs fail-closed, exact-hash patch
anchors, immutable runtime links, profile state migration, and AGPL source
availability. -->

## Testing

- [ ] `node scripts/verify.mjs`
- [ ] `node --test test/*.test.mjs`
- [ ] Link the current head's `CI checks passed` and native Web/Tavern amd64 + arm64 image smoke for image-input changes. For a skipped matrix, explain why.
- [ ] Check direct runtime field tests when changing a runtime or patch.
- [ ] If the Tavern graph changed, regenerate and review the affected locks. Web has no committed runtime or profile lock.

## Release impact

- [ ] No image or release-tag change
- [ ] Web image/tag updated: `web-<distribution>` / `dsh-web:<distribution>`
- [ ] Tavern image/tag updated: `tavern-<version>` / `dsh-tavern:<version>` (preview suffix matches the reviewed DSH 0.4-compatible `main` commit)
- [ ] `versions.json` version, commit, hashes, release tag and docs move together

## Checklist

- [ ] Human review requested; no `automerge` or direct push to `main`
- [ ] No deployment secrets, real owner subjects or private keys in code, logs or images
- [ ] Forward-auth fails closed: every HTTP request and WebSocket upgrade requires edge approval via verified SSO or HTTPS `basic_auth`; no DSH login, token or QR fallback
- [ ] Header/CIDR changes follow `docs/forward-auth.md` and test that a launch-token URL cannot bypass the edge
- [ ] Upstream exact-hash patches and theme hashes were re-based deliberately, not loosened
- [ ] README/docs/NOTICE/AGPL corresponding-source statements remain accurate
- [ ] No unrelated dependency or version churn
