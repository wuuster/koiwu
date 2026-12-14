# Releasing

## Once: let GitHub publish to npm

On npmjs.com, open the package, then Settings → Trusted publishing → GitHub Actions:

- Organization or user: `wuuster`
- Repository: `koiwu`
- Workflow filename: `react-hooklink-release.yml`
- Environment name: leave empty
- Allowed actions: leave direct `npm publish` off (staging is always allowed)

npm expires a new entry that isn't used within two days, so add it just before a release.

## Each release

1. Run `npm version <patch|minor|major> --no-git-tag-version` and add a matching section to `CHANGELOG.md`.
2. Commit, push, and wait for the checks to pass.
3. Run `git tag react-hooklink-vX.Y.Z`, then `git push origin react-hooklink-vX.Y.Z`.
4. On npmjs.com, open Staged Packages, check the version and approve it.
5. On GitHub, publish the draft release.
