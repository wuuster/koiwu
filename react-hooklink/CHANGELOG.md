# Changelog

Versions follow [semantic versioning](https://semver.org). Until 1.0.0, a minor release may include breaking changes.

## 0.2.0

No hook behaves differently.

- Apps that don't use `useCookie`, `useGlobalState` or `useLocalStorage` no longer include leftover code from them.
- Every change is checked on React 18 and 19, with limits on test coverage and size.
- Releases are built on GitHub and go live only after a maintainer approves them on npm.

## 0.1.0

First release: 22 hooks and helpers.
