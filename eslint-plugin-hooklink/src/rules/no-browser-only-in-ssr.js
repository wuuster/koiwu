import { isHooklink, specsFor } from '../spec.js';

// A hook runs only in a client component. In a React Server Component, calling one fails when the page renders.
// The spec marks such exports with client: true (every hook, and createDataSource, which starts a Web Worker).
//
// A file counts as a server component when it has no 'use client' directive and either imports 'server-only' or
// is a Next.js App Router file (app/**/page, layout, template, default, not-found or loading). With
// settings.hooklink.serverComponents set to true, every file without 'use client' counts, for a project that
// scopes this rule to its server folders itself.
// A Next.js App Router file: one of these names, somewhere under a folder called app. Split, not one regular
// expression, so a long path can't make the check slow.
const ROUTE_FILE = /^(?:page|layout|template|default|not-found|loading)\.[cm]?[jt]sx?$/;
const isAppRouterFile = (filename) => {
  const parts = filename.split(/[\\/]/);
  return ROUTE_FILE.test(parts.at(-1)) && parts.slice(0, -1).includes('app');
};

export default {
  meta: {
    type: 'problem',
    docs: { description: "Don't call Hooklink hooks in React Server Components", url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#no-browser-only-in-ssr' },
    schema: [],
    messages: {
      server: "{{name}} only runs in a client component, and this file is a React Server Component. Add 'use client' at the top, or move the call into a client component.",
    },
  },
  create(context) {
    const locals = new Map();
    let server = false;
    return {
      Program(program) {
        const directives = program.body.filter((n) => n.type === 'ExpressionStatement' && n.directive).map((n) => n.directive);
        if (directives.includes('use client')) return;
        const imports = program.body.filter((n) => n.type === 'ImportDeclaration');
        server = context.settings?.hooklink?.serverComponents === true || isAppRouterFile(context.filename ?? '') || imports.some((n) => n.source.value === 'server-only');
        if (!server) return;
        const spec = specsFor(context);
        for (const node of imports) {
          if (!isHooklink(node.source.value) || node.importKind === 'type') continue;
          for (const s of node.specifiers) {
            if (s.type !== 'ImportSpecifier' || s.importKind === 'type') continue;
            const name = s.imported.name ?? s.imported.value;
            const found = spec.find(node.source.value, name);
            // Without a spec, a name like useX is still a hook.
            if (found ? found.client : /^use[A-Z0-9]/.test(name)) locals.set(s.local.name, name);
          }
        }
      },
      CallExpression(node) {
        if (!server || node.callee.type !== 'Identifier' || !locals.has(node.callee.name)) return;
        context.report({ node, messageId: 'server', data: { name: locals.get(node.callee.name) } });
      },
    };
  },
};
