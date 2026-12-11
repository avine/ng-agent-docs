# Releasing

A release is published to npm by GitHub Actions, never from a local machine: pushing a version tag
runs the whole test matrix, then `npm publish`. See
[.github/workflows/publish.yml](.github/workflows/publish.yml).

## One-time setup: npm Trusted Publishing

The workflow has no npm token. npm trusts this one workflow instead: on each run, GitHub gives it a
short-lived identity token (OIDC), which npm checks before accepting the package. It must be set up
once on npmjs.com, or the publish step fails after the tests pass:

> npmjs.com → package `ng-agent-docs` → Settings → Trusted Publisher → GitHub Actions
>
> - Organization or user: `avine`
> - Repository: `ng-agent-docs`
> - Workflow filename: `publish.yml`
> - Environment: empty

## Choose the version

Semantic versioning, with the 0.x rule: a user with `^0.1.0` gets `0.1.x` updates automatically, not
`0.2.0`.

| Change since the last release                                                                             | Command             | Example         |
| --------------------------------------------------------------------------------------------------------- | ------------------- | --------------- |
| Breaking: an option renamed or removed, an exit code, the output, a new warning (fails `--strict` builds) | `npm version minor` | `0.1.3 → 0.2.0` |
| Anything else: a fix, a new option                                                                        | `npm version patch` | `0.1.3 → 0.1.4` |

From `1.0.0` on, a breaking change is `npm version major`, and a new feature `npm version minor`.

## Release

```bash
git switch main
git pull
git status              # must be clean: npm version refuses otherwise
npm version minor       # or patch: see above
git push --follow-tags
```

`npm version` updates the version in `package.json` and `package-lock.json`, commits them as `X.Y.Z`,
and tags the commit `vX.Y.Z`. `git push --follow-tags` pushes the commits and the tag.

## What the workflow does

The `vX.Y.Z` tag runs the **Publish** workflow:

1. The tests of the CI: format, typecheck, unit and snapshot tests, the bundled command, the demo
   website, on Ubuntu, macOS and Windows with Node 22, 24 and 26. One failure and nothing is published.
2. A check that the tag matches the version in `package.json`.
3. `npm ci`, then `npm publish --provenance`: `prepack` bundles `dist/` first, and npm shows a
   provenance attestation on the package page, proving it was built by this workflow from this commit.

## Check

- GitHub → Actions → Publish: both jobs green.
- `npm view ng-agent-docs version` prints the new version.
- The package page on npmjs.com shows it, with the provenance badge.

## If it fails

**The tests fail**: nothing is published. Fix the problem on `main`, then move the tag to the fixed
commit and push again:

```bash
git tag -d vX.Y.Z
git push origin :refs/tags/vX.Y.Z
# commit the fix on main, then:
git tag -a vX.Y.Z -m X.Y.Z
git push --follow-tags
```

**The tests pass, the publish step fails**: most likely the Trusted Publishing setup (see above). Fix
it on npmjs.com, then GitHub → Actions → the failed run → Re-run failed jobs. No new tag is needed.

**The version is already on npm**: npm never accepts the same version twice, even after an unpublish.
Run `npm version patch` again for the next number.

## A bad release

A published version cannot be replaced. Publish the fix as a new version, then warn the users of the bad
one: `npm deprecate ng-agent-docs@X.Y.Z "Broken: use X.Y.Z+1 or later"` (from a local machine, logged in
with `npm login`).
