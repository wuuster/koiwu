# Releasing

These steps are for every package. The tag is the package's folder, `-v` and its version, such as `react-hooklink-ai-v0.1.0`. Release core first, then data, then UI and AI, which list the others as peer dependencies.

## Once: let GitHub publish to npm

On npmjs.com, open the package, then Settings → Trusted publishing → GitHub Actions:

- Organization or user: `wuuster`
- Repository: `koiwu`
- Workflow filename: `react-hooklink-release.yml`
- Environment name: leave empty
- Allowed actions: leave direct `npm publish` off (staging is always allowed)

npm expires a new entry that isn't used within two days, so add it just before a release.

## Each release

1. In the package folder, run `npm version <patch|minor|major> --no-git-tag-version` and add a matching section to `CHANGELOG.md`.
2. Commit, push, and wait for the checks to pass.
3. Run `git tag <folder>-vX.Y.Z`, then `git push origin <folder>-vX.Y.Z`.
4. On npmjs.com, open Staged Packages, check the version and approve it.
5. On GitHub, publish the draft release.

## Once: a package that is not on npm yet

Trusted publishing is set on a package's npm page, so the first version of a new package, such as `@koiwu/react-hooklink-ai`, is published by hand by a maintainer.

1. Release core and data, and approve them on npm.
2. On an up to date `master`, run `npm ci`, build core and data, then run `npm publish --access public` in the new package's folder. npm asks for your security key.
3. Add the trusted publisher as above. Later versions follow "Each release".
4. Tagging the first version would try to publish it again, so do not. Create its GitHub release by hand.

## After a release

1. Publish the docs site: run the "publish docs" workflow in `hooklink/hooklink.github.io`.
2. Set the released versions in `hosted/build.mjs` (add a new package), then deploy hooklink.org again as `hosted/README.md` describes.
