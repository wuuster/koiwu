<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Server rendering

## Server rendering

Everything renders on the server, where browser values get a stand-in: `useMediaQuery` returns its second argument, `useCookie` its second argument, `useOnlineStatus` and `usePageVisibility` their argument (`true` by default), `useScroll`, `useWindowSize` and `useElementSize` zero, `useElement` `null`, and `useIdle` and `useIntersectionObserver` `false`. Saved, shared and URL state start from the initial value. `useAsync` reports `loading`. `useReducedMotion` returns its argument (`true` by default), `useFocusVisible` returns `false`, and `useRovingTabIndex` starts from `initialIndex`. The other accessibility hooks only act once the page has loaded, and `useAnnouncer`'s function does nothing on the server. Forms render their initial values on the server.
